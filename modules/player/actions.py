# modules/player/actions.py
# (VERSÃO FINAL: COMPATÍVEL COM OBJECTID E NOVA AUTH)

from __future__ import annotations
from datetime import datetime, timedelta, timezone
import time
from typing import Optional, Union
import logging
import asyncio

from telegram.ext import Application

# --- IMPORTS CORRIGIDOS ---
from . import core
from .premium import PremiumManager
from .core import get_player_data, save_player_data, users_collection  # <--- Importando users_collection
from .inventory import add_item_to_inventory
from modules import game_data
from .stats import get_player_total_stats
from modules.game_data.skills import SKILL_DATA

logger = logging.getLogger(__name__)

# -------------------------
# Tempo / utilitários
# -------------------------
def utcnow():
    return datetime.now(timezone.utc)

def _parse_iso(dt_str: str) -> Optional[datetime]:
    if not dt_str:
        return None
    try:
        # aceita "...Z"
        dt = datetime.fromisoformat(str(dt_str).replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        return None

def _ival(x, default=0):
    try:
        return int(float(x))
    except Exception:
        return int(default)

# -------------------------
# Energia (LÓGICA BLINDADA PARA LENDA/VIP)
# -------------------------
def get_player_max_energy(player_data: dict) -> int:
    """
    Calcula energia máxima.
    BLINDAGEM: Se o tier diz 'lenda', recebe o bônus, independente da data.
    """
    base_max = 20
    tier = str(player_data.get("premium_tier", "free")).lower()

    bonus = 0
    if tier == "lenda":
        bonus = 15
    elif tier == "vip":
        bonus = 10
    elif tier == "premium":
        bonus = 5
    elif tier == "admin":
        bonus = 50

    return base_max + bonus

def spend_energy(player_data: dict, amount: int = 1) -> bool:
    amount = max(0, int(amount))
    if amount == 0:
        return True

    max_e = get_player_max_energy(player_data)
    cur = _ival(player_data.get("energy", 0))

    if cur < amount:
        return False

    if cur >= max_e:
        player_data["energy_last_ts"] = utcnow().isoformat()

    player_data["energy"] = cur - amount
    return True

def add_energy(player_data: dict, amount: int = 1) -> dict:
    max_e = get_player_max_energy(player_data)
    cur = _ival(player_data.get("energy", 0))
    player_data["energy"] = max(0, min(cur + int(amount), max_e))
    return player_data

def sanitize_and_cap_energy(player_data: dict):
    max_e = get_player_max_energy(player_data)
    current_raw = player_data.get("energy")
    current_val = _ival(current_raw, max_e) if current_raw is not None else max_e
    player_data["energy"] = max(0, min(current_val, max_e))

    if not player_data.get("energy_last_ts"):
        anchor = _parse_iso(player_data.get("last_energy_ts")) or utcnow()
        player_data["energy_last_ts"] = anchor.isoformat()
    player_data.pop("last_energy_ts", None)

# -------------------------
# Regeneração (VELOCIDADE VIP)
# -------------------------
def _get_regen_seconds(player_data: dict) -> int:
    tier = str(player_data.get("premium_tier", "free")).lower()

    if tier == "lenda":
        return 120    # 2 min
    if tier == "vip":
        return 180      # 3 min
    if tier == "premium":
        return 300  # 5 min
    if tier == "admin":
        return 10     # Admin

    return 420  # 7 min (Padrão)

def _apply_energy_autoregen_inplace(player_data: dict) -> bool:
    changed = False
    max_e = get_player_max_energy(player_data)
    cur = _ival(player_data.get("energy"), 0)

    last_raw = player_data.get("energy_last_ts") or player_data.get("last_energy_ts")
    now = utcnow()
    last_ts = _parse_iso(last_raw)

    if last_ts is None or last_ts > now:
        player_data["energy_last_ts"] = now.isoformat()
        return True

    regen_s = _get_regen_seconds(player_data)

    if cur >= max_e:
        player_data["energy_last_ts"] = now.isoformat()
        return last_raw != player_data["energy_last_ts"]

    elapsed = (now - last_ts).total_seconds()
    if elapsed < regen_s:
        return False

    gained = int(elapsed // regen_s)
    if gained > 0:
        new_energy = min(max_e, cur + gained)
        if new_energy != cur:
            player_data["energy"] = new_energy
            changed = True

        if new_energy >= max_e:
            player_data["energy_last_ts"] = now.isoformat()
        else:
            remainder = elapsed % regen_s
            player_data["energy_last_ts"] = (now - timedelta(seconds=remainder)).isoformat()
        changed = True

    return changed

# -------------------------
# Mana e Stats
# -------------------------
async def get_player_max_mana(player_data: dict, total_stats: dict | None = None) -> int:
    if total_stats is None:
        total_stats = await get_player_total_stats(player_data)
    return _ival(total_stats.get("max_mana"), 50)

async def add_mana(player_data: dict, amount: int, total_stats: dict | None = None):
    max_m = await get_player_max_mana(player_data, total_stats)
    cur = _ival(player_data.get("current_mp", 0))
    player_data["current_mp"] = max(0, min(cur + int(amount), max_m))

def spend_mana(player_data: dict, amount: int) -> bool:
    amount = max(0, int(amount))
    cur = _ival(player_data.get("current_mp", 0))
    if cur < amount:
        return False
    player_data["current_mp"] = cur - amount
    return True

# -------------------------
# Efeitos de Itens
# -------------------------
def apply_item_effects(player_data: dict, effects: dict) -> list[str]:
    messages = []

    if "learn_skill" in effects:
        skill_id = effects["learn_skill"]
        skill_info = SKILL_DATA.get(skill_id)
        if not skill_info:
            messages.append("⚠️ Habilidade desconhecida.")
        else:
            current_skills = player_data.get("skills")
            if not isinstance(current_skills, dict):
                # Lista antiga: converte mantendo as habilidades que já existiam.
                antigas = current_skills if isinstance(current_skills, list) else []
                current_skills = {sid: {"rarity": "comum", "progress": 0} for sid in antigas if isinstance(sid, str)}
                player_data["skills"] = current_skills
            if skill_id in current_skills:
                messages.append(f"⚠️ Já conhece {skill_info['display_name']}!")
            else:
                current_skills[skill_id] = {"rarity": "comum", "progress": 0}
                messages.append(f"✨ Aprendeu: {skill_info['display_name']}!")

    if "heal" in effects:
        amount = effects["heal"]
        max_hp = _ival(player_data.get("max_hp", 100))
        old_hp = player_data.get("current_hp", 0)
        new_hp = min(max_hp, old_hp + amount)
        player_data["current_hp"] = new_hp
        messages.append(f"❤️ Recuperou {new_hp - old_hp} HP.")

    if "add_energy" in effects:
        amount = effects["add_energy"]
        add_energy(player_data, amount)
        messages.append(f"⚡ Recuperou {amount} Energia.")

    if "add_xp" in effects:
        amount = effects["add_xp"]
        player_data["xp"] = _ival(player_data.get("xp", 0)) + amount
        messages.append(f"🧠 Ganhou {amount} XP.")

    return messages

# -------------------------
# Ações Temporizadas e PvP
# -------------------------
async def set_last_chat_id(user_id: str, chat_id: int):
    """
    Atualiza o último chat ID do usuário.
    user_id DEVE ser string (ObjectId).
    """
    pdata = await get_player_data(user_id)
    if pdata:
        pdata["last_chat_id"] = int(chat_id)
        await save_player_data(user_id, pdata)

def ensure_timed_state(pdata: dict, action: str, seconds: int, details: dict | None, chat_id: int | None):
    start = utcnow().replace(microsecond=0)
    finish = start + timedelta(seconds=int(seconds))
    pdata["player_state"] = {
        "action": action,
        "started_at": start.isoformat(),
        "finish_time": finish.isoformat(),
        "details": details or {}
    }
    if chat_id is not None:
        pdata["last_chat_id"] = int(chat_id)
    return pdata

async def try_finalize_timed_action_for_user(user_id: str) -> tuple[bool, str | None]:
    """
    Finaliza uma ação se o tempo já passou.
    Usado quando o usuário interage e a ação já deveria ter acabado.

    ⚠️ Importante:
    - Coleta ("collecting") NÃO é finalizada aqui.
      Ela é finalizada exclusivamente por job_handler + recovery_manager.
    """
    player_data = await get_player_data(user_id)
    if not player_data:
        return False, None

    state = player_data.get("player_state") or {}
    action = state.get("action")

    # 🚫 Coleta NÃO é finalizada aqui (evita apagar state e perder recompensa)
    if action == "collecting":
        return False, None

    if not state.get("finish_time"):
        return False, None

    try:
        end_time = _parse_iso(state["finish_time"])
        if not end_time:
            return False, None

        if utcnow() < end_time:
            return False, None

        reward_summary = f"Ação '{action}' finalizada."
        if action == "travel":
            dest = (state.get("details") or {}).get("destination")
            if dest:
                player_data["current_location"] = dest

        player_data["player_state"] = {"action": "idle"}
        await save_player_data(user_id, player_data)
        return True, reward_summary

    except Exception as e:
        logger.error(f"Erro finalizar ação: {e}")
        return False, None

def get_pvp_points(player_data: dict) -> int:
    return _ival(player_data.get("pvp_points"), 0)

def add_pvp_points(player_data: dict, amount: int):
    val = max(0, get_pvp_points(player_data) + int(amount))
    player_data["pvp_points"] = val
    return val

async def heal_player(player_data: dict, amount: int):
    max_hp = _ival(player_data.get("max_hp", 100))
    player_data["current_hp"] = min(max_hp, _ival(player_data.get("current_hp", 0)) + int(amount))

def add_buff(player_data: dict, buff_info: dict):
    if "active_buffs" not in player_data:
        player_data["active_buffs"] = []
    player_data["active_buffs"].append({
        "stat": buff_info.get("stat"),
        "value": buff_info.get("value"),
        "turns_left": buff_info.get("duration_turns")
    })

# -------------------------
# WATCHDOG (Recuperação de Ações)
# -------------------------
async def check_stale_actions_on_startup(application: Application):
    """
    Verifica ações presas no banco 'users'.
    Recupera Jobs perdidos após reinicialização.

    ⚠️ Nota:
    - "collecting" NÃO é tratado aqui. Coleta é responsabilidade do recovery_manager.
    """
    if users_collection is None:
        logger.warning("[Watchdog] Coleção 'users' não disponível.")
        return

    # Imports Locais para evitar ciclo no topo
    try:
        # ✅ CORREÇÃO: Importar do ENGINE, não do Handler
        from modules.auto_hunt_engine import finish_auto_hunt_job

        from handlers.menu.region import finish_travel_job
        from handlers.refining_handler import (
            finish_refine_job,
            finish_dismantle_job,
            finish_bulk_dismantle_job
        )
    except ImportError as e:
        logger.error(f"[Watchdog] Falha ao importar jobs handlers: {e}")
        return

    logger.info("[Watchdog] Iniciando verificação de ações pendentes (Users Collection)...")
    now = utcnow()

    actions_to_check = (
        "auto_hunting",
        "travel",
        "refining",
        "refining_batch",
        "dismantling",
        "dismantling_batch",
    )
    query = {"player_state.action": {"$in": actions_to_check}}

    try:
        cursor = users_collection.find(query)

        restored_count = 0
        for pdata in cursor:
            user_id = str(pdata.get("_id"))
            chat_id = pdata.get("last_chat_id")

            if not chat_id:
                continue

            state = pdata.get("player_state", {})
            action = state.get("action")
            details = state.get("details") or {}
            finish_iso = state.get("finish_time")
            end_time = _parse_iso(finish_iso) if finish_iso else None

            if not end_time:
                continue

            restored_count += 1

            delay = 1 if now >= end_time else (end_time - now).total_seconds()
            prefix = f"wd_{action}_{user_id}"

            try:
                # --- AUTO HUNT ---
                if action == "auto_hunting":
                    job_data = {
                        "user_id": user_id,
                        "chat_id": chat_id,
                        "message_id": state.get("message_id"),
                        "hunt_count": details.get("hunt_count"),
                        "region_key": details.get("region_key")
                    }
                    application.job_queue.run_once(
                        finish_auto_hunt_job,
                        when=delay,
                        data=job_data,
                        name=f"{prefix}_ah"
                    )

                # --- TRAVEL ---
                elif action == "travel":
                    job_data = {
                        "user_id": user_id,
                        "dest": details.get("destination")
                    }
                    application.job_queue.run_once(
                        finish_travel_job,
                        when=delay,
                        chat_id=chat_id,
                        data=job_data,
                        name=f"{prefix}_tr"
                    )

                # --- REFINING (ÚNICO E LOTE) ---
                elif action in ("refining", "refining_batch"):
                    job_data = {
                        "user_id": user_id,
                        "rid": details.get("recipe_id"),
                        "message_id_to_delete": details.get("message_id_to_delete")
                    }
                    application.job_queue.run_once(
                        finish_refine_job,
                        when=delay,
                        chat_id=chat_id,
                        data=job_data,
                        name=f"{prefix}_ref"
                    )

                # --- DISMANTLING (SINGLE) ---
                elif action == "dismantling":
                    job_data = details.copy()
                    job_data["user_id"] = user_id
                    application.job_queue.run_once(
                        finish_dismantle_job,
                        when=delay,
                        chat_id=chat_id,
                        data=job_data,
                        name=f"{prefix}_dis"
                    )

                # --- DISMANTLING (BATCH) ---
                elif action == "dismantling_batch":
                    job_data = details.copy()
                    job_data["user_id"] = user_id
                    application.job_queue.run_once(
                        finish_bulk_dismantle_job,
                        when=delay,
                        chat_id=chat_id,
                        data=job_data,
                        name=f"{prefix}_dis_batch"
                    )

            except Exception as e:
                logger.error(f"[Watchdog] Erro ao restaurar user {user_id}: {e}")

        logger.info(f"[Watchdog] {restored_count} ações restauradas com sucesso.")

    except Exception as e:
        logger.error(f"[Watchdog] Erro Crítico: {e}")
