"""Persistent, server-authoritative dynamic events for Eldora."""
from __future__ import annotations

from datetime import datetime, time as datetime_time, timedelta, timezone
from hashlib import sha256
from copy import deepcopy
from zoneinfo import ZoneInfo

from bson import ObjectId
from pymongo import ReturnDocument

from modules.player.core import users_collection
from modules.game_data.items import ITEMS_DATA


EVENTS = users_collection.database["dynamic_events"] if users_collection is not None else None
PARTICIPANTS = users_collection.database["dynamic_event_participants"] if users_collection is not None else None
CONTRIBUTIONS = users_collection.database["dynamic_event_contributions"] if users_collection is not None else None
_indexes_ready = False

DEFAULT_TIERS = [25, 80, 170, 300, 500]
DEFAULT_REWARDS = [
    {"gold": 100, "items": [{"item_id": "folha_sombria", "quantity": 2}]},
    {"gold": 200, "items": [{"item_id": "essencia_purificadora", "quantity": 1}]},
    {"gold": 350, "items": [{"item_id": "folha_sombria", "quantity": 5}]},
    {"gold": 500, "items": [{"item_id": "essencia_purificadora", "quantity": 3}]},
    {"gold": 1000, "items": [{"item_id": "folha_sombria", "quantity": 10}, {"item_id": "tomo_habilidade_classe", "quantity": 1}]},
]
DEFAULT_CORRUPTION = {
    "enabled": False,
    "chance": 15,
    "portal_enabled": True,
    "modifiers": {"hp": 2.0, "attack": 2.0, "defense": 2.0, "xp": 1.15},
    "essence_drop_chance": 8,
}
INVASION_TIMEZONE = ZoneInfo("America/Sao_Paulo")
INVASION_DURATION_DAYS = 7
DEFAULT_INVASION_BANNER = "https://raw.githubusercontent.com/Eldorabotpy/static-img/main/assets/banners/Portal%20Sombrio.png"


class EventError(ValueError):
    pass


def utcnow():
    return datetime.now(timezone.utc)


def points_after_daily_cap(base_points, already_today, daily_cap):
    return min(max(0, int(base_points)), max(0, int(daily_cap) - int(already_today)))


# Meta justa da Invasão Sombria: acompanha quem participa.
# 500 pontos por participante, no mínimo 500, sem teto. A meta é recalculada
# quando um jogador novo faz o primeiro ponto e nunca diminui.
META_POR_PARTICIPANTE = 500
META_MINIMA = 500

# Faixas coletivas da Invasão Sombria (porcentagem da meta). A faixa de 100%
# usa a recompensa coletiva configurada no evento. Uma faixa alcançada fica
# registrada no evento e não se perde se a meta subir depois.
FAIXAS_COLETIVAS = [25, 50, 75, 100]
RECOMPENSAS_FAIXAS_COLETIVAS = [
    {"gold": 100, "items": [{"item_id": "folha_sombria", "quantity": 2}]},
    {"gold": 200, "items": [{"item_id": "essencia_purificadora", "quantity": 1}]},
    {"gold": 350, "items": [{"item_id": "folha_sombria", "quantity": 4}]},
]


def meta_justa(participantes):
    return max(META_MINIMA, META_POR_PARTICIPANTE * max(0, int(participantes or 0)))


def usa_meta_justa(event):
    return str((event or {}).get("event_key", "")).startswith("invasao-sombria-")


def meta_justa_do_evento(event):
    return meta_justa(event.get("participant_count", 0))


def com_meta_atual(event):
    """Invasões criadas com a regra antiga mostram já a meta por participante."""
    if event and usa_meta_justa(event) and not event.get("global_completed_at"):
        event["global_goal"] = max(int(event.get("global_goal", 0) or 0), meta_justa_do_evento(event))
    return event


# Chefe vencido na invasão dos portões: 10 pontos vezes o número da onda.
PONTOS_CHEFE_INVASAO_POR_ONDA = 10


def pontos_chefe_invasao(onda):
    return PONTOS_CHEFE_INVASAO_POR_ONDA * max(1, int(onda or 1))


def pontos_da_acao(event, kind, ja_hoje):
    """Pontos de uma ação; a Invasão Sombria não tem teto diário."""
    base = max(0, int((event.get("rules") or {}).get(kind, 0)))
    if usa_meta_justa(event):
        return base
    return points_after_daily_cap(base, ja_hoje, event.get("daily_cap", 0))


def faixas_coletivas_alcancadas(pontos, meta):
    pontos, meta = max(0, int(pontos or 0)), max(1, int(meta or 0))
    return [i for i, pct in enumerate(FAIXAS_COLETIVAS) if pontos * 100 >= pct * meta]


def faixas_coletivas_do_evento(event):
    """Faixas já alcançadas: as registradas mais as que o progresso atual cobre."""
    faixas = {int(i) for i in (event.get("collective_tiers_reached") or [])}
    faixas.update(faixas_coletivas_alcancadas(event.get("global_points", 0), event.get("global_goal", 0)))
    if event.get("global_completed_at"):
        faixas.add(len(FAIXAS_COLETIVAS) - 1)
    return sorted(faixas)


def recompensa_faixa_coletiva(event, indice):
    if indice == len(FAIXAS_COLETIVAS) - 1:
        return deepcopy(event.get("collective_reward") or {})
    return deepcopy(RECOMPENSAS_FAIXAS_COLETIVAS[indice])


def ensure_indexes():
    global _indexes_ready
    if EVENTS is None:
        return
    if _indexes_ready:
        return
    EVENTS.create_index("event_key", unique=True)
    EVENTS.create_index([("state", 1), ("starts_at", 1), ("ends_at", 1)])
    PARTICIPANTS.create_index([("event_id", 1), ("character_id", 1)], unique=True)
    PARTICIPANTS.create_index([("event_id", 1), ("points", -1), ("updated_at", 1)])
    CONTRIBUTIONS.create_index([("event_id", 1), ("character_id", 1), ("action_key", 1)], unique=True)
    _indexes_ready = True


def _event_id(event_id):
    try:
        return ObjectId(str(event_id))
    except Exception as exc:
        raise EventError("Evento inválido.") from exc


def _public(doc):
    if not doc:
        return None
    result = dict(doc)
    result["id"] = str(result.pop("_id"))
    return result


def normalize_config(data: dict, *, partial=False):
    cfg = {}
    if not partial or "title" in data:
        cfg["title"] = str(data.get("title", "")).strip()[:80]
        if not cfg["title"]:
            raise EventError("Informe o nome do evento.")
    for key, limit in (("description", 1000), ("banner", 500)):
        if key in data or not partial:
            cfg[key] = str(data.get(key, "")).strip()[:limit]
    if cfg.get("banner") and not cfg["banner"].startswith("https://"):
        raise EventError("O banner deve usar um endereço HTTPS.")
    if not partial or "starts_at" in data:
        cfg["starts_at"] = _parse_date(data.get("starts_at"))
    if not partial or "ends_at" in data:
        cfg["ends_at"] = _parse_date(data.get("ends_at"))
    if "starts_at" in cfg and "ends_at" in cfg and cfg["ends_at"] <= cfg["starts_at"]:
        raise EventError("O encerramento precisa ser posterior ao início.")
    for key, minimum, maximum, default in (
        ("global_goal", 1, 100_000_000, 5000),
        ("daily_cap", 1, 100_000, 150),
        ("min_level", 1, 10000, 1),
        ("collective_min_points", 1, 100_000, 25),
    ):
        if key in data or not partial:
            value = int(data.get(key, default))
            if not minimum <= value <= maximum:
                raise EventError(f"{key} fora do intervalo permitido.")
            cfg[key] = value
    if "rules" in data or not partial:
        rules = data.get("rules") or {"creature": 1, "elite": 5, "dungeon": 20, "event_boss": 50}
        cfg["rules"] = {}
        for key in ("creature", "elite", "dungeon", "event_boss"):
            value = int(rules.get(key, 0))
            if not 0 <= value <= 10000:
                raise EventError("Regra de pontuação inválida.")
            cfg["rules"][key] = value
    if "tiers" in data or not partial:
        tiers = data.get("tiers") or DEFAULT_TIERS
        if not isinstance(tiers, list) or not 1 <= len(tiers) <= 10:
            raise EventError("Configure de 1 a 10 marcos de recompensa.")
        cfg["tiers"] = [int(x) for x in tiers]
        if any(x <= 0 for x in cfg["tiers"]) or cfg["tiers"] != sorted(set(cfg["tiers"])):
            raise EventError("Os marcos devem ser únicos e crescentes.")
    if "rewards" in data or not partial:
        rewards = data.get("rewards") or DEFAULT_REWARDS
        if not isinstance(rewards, list) or len(rewards) != len(cfg.get("tiers", DEFAULT_TIERS)):
            raise EventError("Informe uma recompensa para cada marco.")
        cfg["rewards"] = [_validate_reward(r) for r in rewards]
    if "collective_reward" in data or not partial:
        cfg["collective_reward"] = _validate_reward(data.get("collective_reward") or {"gold": 750, "items": [{"item_id": "essencia_purificadora", "quantity": 2}]})
    if "corruption" in data or not partial:
        raw_corruption = data.get("corruption") or {}
        if not isinstance(raw_corruption, dict):
            raise EventError("A configuração de corrupção precisa ser um objeto.")
        enabled = raw_corruption.get("enabled", False)
        if not isinstance(enabled, bool):
            raise EventError("A opção de corrupção precisa ser verdadeira ou falsa.")
        portal_enabled = raw_corruption.get("portal_enabled", True)
        if not isinstance(portal_enabled, bool):
            raise EventError("A opção do Portal Sombrio precisa ser verdadeira ou falsa.")
        try:
            chance = int(raw_corruption.get("chance", DEFAULT_CORRUPTION["chance"]))
        except (TypeError, ValueError) as exc:
            raise EventError("A chance de corrupção precisa ser um número inteiro.") from exc
        if not 0 <= chance <= 100:
            raise EventError("A chance de corrupção deve ficar entre 0 e 100.")
        raw_modifiers = raw_corruption.get("modifiers") or DEFAULT_CORRUPTION["modifiers"]
        if not isinstance(raw_modifiers, dict):
            raise EventError("Os modificadores da corrupção precisam ser um objeto.")
        modifiers = {}
        for stat, default in DEFAULT_CORRUPTION["modifiers"].items():
            try:
                value = float(raw_modifiers.get(stat, default))
            except (TypeError, ValueError) as exc:
                raise EventError(f"Modificador de {stat} inválido.") from exc
            if not 1.0 <= value <= 4.0:
                raise EventError(f"Modificador de {stat} deve ficar entre 1 e 4.")
            modifiers[stat] = value
        try:
            essence_drop_chance = int(raw_corruption.get(
                "essence_drop_chance", DEFAULT_CORRUPTION["essence_drop_chance"]
            ))
        except (TypeError, ValueError) as exc:
            raise EventError("A chance da Essência Sombria precisa ser um número inteiro.") from exc
        if not 0 <= essence_drop_chance <= 100:
            raise EventError("A chance da Essência Sombria deve ficar entre 0 e 100.")
        cfg["corruption"] = {
            "enabled": enabled,
            "chance": chance,
            "portal_enabled": portal_enabled,
            "modifiers": modifiers,
            "essence_drop_chance": essence_drop_chance,
        }
    if "tiers" in cfg and "rewards" not in cfg and not partial:
        cfg["rewards"] = DEFAULT_REWARDS[:len(cfg["tiers"])]
    if "tiers" in cfg and "rewards" in cfg and len(cfg["tiers"]) != len(cfg["rewards"]):
        raise EventError("A quantidade de recompensas deve corresponder aos marcos.")
    return cfg


def _parse_date(value):
    if isinstance(value, datetime):
        dt = value
        # PyMongo decodes BSON datetimes as naive UTC unless tz_aware is enabled.
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
    else:
        try:
            dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except Exception as exc:
            raise EventError("Data inválida; use ISO 8601 com fuso horário.") from exc
    if dt.tzinfo is None:
        raise EventError("As datas precisam incluir fuso horário.")
    return dt.astimezone(timezone.utc)


def _validate_reward(value):
    if not isinstance(value, dict):
        raise EventError("Formato de recompensa inválido.")
    gold = int(value.get("gold", 0))
    if gold < 0 or gold > 1_000_000:
        raise EventError("Quantidade de ouro inválida.")
    items = []
    for entry in value.get("items", []):
        item_id = str(entry.get("item_id", ""))
        qty = int(entry.get("quantity", 0))
        meta = ITEMS_DATA.get(item_id)
        if not meta or not meta.get("stackable") or not 1 <= qty <= 10000:
            raise EventError(f"Item ou quantidade inválida: {item_id or '(vazio)'}.")
        items.append({"item_id": item_id, "quantity": qty})
    return {"gold": gold, "items": items}


def create_event(data: dict):
    ensure_indexes()
    cfg = normalize_config(data)
    now = utcnow()
    doc = {
        **cfg,
        "event_key": str(data.get("event_key") or f"invasao-sombria-{now:%Y%m%d%H%M%S}"),
        "state": "scheduled" if cfg["starts_at"] > now else "active",
        "global_points": 0,
        "participant_count": 0,
        "global_completed_at": None,
        "created_at": now,
        "updated_at": now,
    }
    if usa_meta_justa(doc):
        doc["global_goal"] = meta_justa(0)
        doc["collective_tiers_reached"] = []
    result = EVENTS.insert_one(doc)
    return _public({**doc, "_id": result.inserted_id})


def monthly_invasion_windows(now=None):
    """Return the current occurrence (if not over) and the next one in São Paulo time."""
    now = now or utcnow()
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    local_now = now.astimezone(INVASION_TIMEZONE)
    month_start = datetime.combine(
        local_now.date().replace(day=1), datetime_time.min, tzinfo=INVASION_TIMEZONE
    )
    next_month_start = (
        month_start.replace(year=month_start.year + 1, month=1)
        if month_start.month == 12
        else month_start.replace(month=month_start.month + 1)
    )

    windows = []
    for start_local in (month_start, next_month_start):
        end_local = start_local + timedelta(days=INVASION_DURATION_DAYS)
        if start_local == month_start and local_now >= end_local:
            continue
        windows.append({
            "event_key": f"invasao-sombria-mensal-{start_local:%Y%m}",
            "starts_at": start_local.astimezone(timezone.utc),
            "ends_at": end_local.astimezone(timezone.utc),
        })
    return windows


def ensure_monthly_invasion_events(now=None):
    """Idempotently create this month's invasion and pre-schedule next month's."""
    if EVENTS is None:
        return []
    ensure_indexes()
    created = []
    for window in monthly_invasion_windows(now):
        if EVENTS.find_one({"event_key": window["event_key"]}):
            continue
        # Never overlap an existing one-off or recurring Invasão Sombria.
        overlap = EVENTS.find_one({
            "event_key": {"$regex": "^invasao-sombria-"},
            "state": {"$in": ["scheduled", "active"]},
            "starts_at": {"$lt": window["ends_at"]},
            "ends_at": {"$gt": window["starts_at"]},
        })
        if overlap:
            continue
        try:
            created.append(create_event({
                **window,
                "title": "A Invasão Sombria",
                "description": "Criaturas corrompidas ameaçam Eldora. Una forças para estabilizar a fenda e conquiste recompensas pessoais e coletivas.",
                "banner": DEFAULT_INVASION_BANNER,
                "global_goal": META_MINIMA,
                "daily_cap": 150,
                "min_level": 1,
                "rules": {"creature": 1, "elite": 5, "dungeon": 0, "event_boss": 0},
                "corruption": {
                    "enabled": True,
                    "chance": 15,
                    "portal_enabled": True,
                    "modifiers": {"hp": 2.0, "attack": 2.0, "defense": 2.0, "xp": 1.15},
                    "essence_drop_chance": 8,
                },
            }))
        except Exception as exc:
            # The unique event key also protects against two workers creating it together.
            if exc.__class__.__name__ != "DuplicateKeyError":
                raise
    return created


def update_event(event_id, data):
    existing = EVENTS.find_one({"_id": _event_id(event_id), "state": {"$in": ["scheduled", "active"]}})
    if not existing:
        raise EventError("Evento não encontrado ou já encerrado.")
    merged = {**existing, **data}
    normalized = normalize_config(merged)
    cfg = {key: normalized[key] for key in data if key in normalized}
    if usa_meta_justa(existing) and "global_goal" in cfg:
        # O painel reenvia a meta atual; só um valor diferente muda a meta,
        # e nunca abaixo da meta por participantes.
        if int(cfg["global_goal"]) == int(existing.get("global_goal", 0)):
            cfg.pop("global_goal")
        else:
            cfg["global_goal"] = max(int(cfg["global_goal"]), meta_justa(existing.get("participant_count", 0)))
    cfg["updated_at"] = utcnow()
    doc = EVENTS.find_one_and_update({"_id": _event_id(event_id), "state": {"$in": ["scheduled", "active"]}}, {"$set": cfg}, return_document=ReturnDocument.AFTER)
    if not doc:
        raise EventError("Evento não encontrado ou já encerrado.")
    return _public(doc)


def transition_event(event_id, action):
    target = {"start": "active", "end": "ended", "cancel": "cancelled"}.get(action)
    if not target:
        raise EventError("Ação inválida.")
    allowed = ["scheduled", "active"] if action != "start" else ["scheduled"]
    now = utcnow()
    changes = {"state": target, "updated_at": now}
    if action == "start":
        changes["starts_at"] = now
    doc = EVENTS.find_one_and_update({"_id": _event_id(event_id), "state": {"$in": allowed}}, {"$set": changes}, return_document=ReturnDocument.AFTER)
    if not doc:
        raise EventError("Estado do evento não permite essa ação.")
    return _public(doc)


def close_expired_events(now=None):
    if EVENTS is None:
        return
    now = now or utcnow()
    EVENTS.update_many({"state": "scheduled", "starts_at": {"$lte": now}, "ends_at": {"$gt": now}}, {"$set": {"state": "active", "updated_at": now}})
    EVENTS.update_many({"state": {"$in": ["scheduled", "active"]}, "ends_at": {"$lte": now}}, {"$set": {"state": "ended", "updated_at": now}})


def list_events(include_past=False):
    ensure_indexes()
    close_expired_events()
    query = {} if include_past else {"state": {"$in": ["scheduled", "active"]}}
    return [_public(com_meta_atual(x)) for x in EVENTS.find(query).sort("starts_at", -1).limit(50)]


def active_corruption_event(now=None):
    """Retorna a invasão ativa que controla a corrupção dos mobs do mapa."""
    if EVENTS is None:
        return None
    now = now or utcnow()
    close_expired_events(now)
    active = EVENTS.find(
        {
            "state": "active",
            "starts_at": {"$lte": now},
            "ends_at": {"$gt": now},
        }
    ).sort("starts_at", -1)
    for event in active:
        corruption = event.get("corruption")
        # Compatibilidade com Invasões Sombrias criadas antes deste campo existir.
        if not isinstance(corruption, dict):
            if str(event.get("event_key", "")).startswith("invasao-sombria-"):
                corruption = {"enabled": True, "chance": DEFAULT_CORRUPTION["chance"]}
            else:
                continue
        if not corruption.get("enabled"):
            continue
        result = dict(event)
        try:
            chance = int(corruption.get("chance", DEFAULT_CORRUPTION["chance"]))
        except (TypeError, ValueError):
            chance = DEFAULT_CORRUPTION["chance"]
        result["corruption"] = {
            "enabled": True,
            "chance": max(0, min(100, chance)),
            "portal_enabled": corruption.get("portal_enabled", True) is True,
            "modifiers": {
                stat: max(1.0, min(4.0, float((corruption.get("modifiers") or {}).get(stat, default))))
                for stat, default in DEFAULT_CORRUPTION["modifiers"].items()
            },
            "essence_drop_chance": max(0, min(100, int(corruption.get(
                "essence_drop_chance", DEFAULT_CORRUPTION["essence_drop_chance"]
            )))),
        }
        return result
    return None


def event_detail(event_id, character_id=None):
    close_expired_events()
    doc = com_meta_atual(EVENTS.find_one({"_id": _event_id(event_id)}))
    if not doc:
        raise EventError("Evento não encontrado.")
    participant = PARTICIPANTS.find_one({"event_id": doc["_id"], "character_id": str(character_id)}) if character_id else None
    player = None
    if character_id:
        try:
            player = users_collection.find_one(
                {"_id": ObjectId(str(character_id))},
                {"class": 1, "class_key": 1, "classe": 1, "skills": 1, "skills_desbloqueadas": 1},
            )
        except Exception:
            player = None
    safe = _public(doc)
    rewards = _event_rewards_for_player(doc, player, character_id)
    safe["rewards"] = rewards
    safe["personal"] = _public(participant) if participant else {"points": 0, "points_today": 0, "claimed_tiers": [], "collective_claimed": False}
    safe["tiers_view"] = [{"tier": i + 1, "points": points, "reward": rewards[i], "state": "claimed" if participant and i in participant.get("claimed_tiers", []) else "available" if participant and participant.get("points", 0) >= points else "locked"} for i, points in enumerate(doc["tiers"])]
    if usa_meta_justa(doc):
        safe["daily_cap_suspended"] = True
        alcancadas = faixas_coletivas_do_evento(doc)
        # A meta sobe com novos participantes; a barra não volta abaixo da faixa já alcançada.
        atual = min(100, int(doc.get("global_points", 0)) * 100 // max(1, int(doc.get("global_goal", 0))))
        safe["progress_percent"] = max([atual] + [FAIXAS_COLETIVAS[i] for i in alcancadas])
        resgatadas = _faixas_coletivas_resgatadas(participant)
        pontos_ok = bool(participant) and int(participant.get("points", 0)) >= int(doc.get("collective_min_points", 1))
        safe["collective_tiers_view"] = [
            {
                "tier": i + 1,
                "percent": pct,
                "reached": i in alcancadas,
                "reward": _recompensa_faixa_para(doc, player, character_id, i),
                "state": "claimed" if i in resgatadas else "available" if i in alcancadas and pontos_ok else "locked",
            }
            for i, pct in enumerate(FAIXAS_COLETIVAS)
        ]
    return safe


def _faixas_coletivas_resgatadas(participant):
    resgatadas = {int(i) for i in ((participant or {}).get("collective_claimed_tiers") or [])}
    if (participant or {}).get("collective_claimed"):
        resgatadas.add(len(FAIXAS_COLETIVAS) - 1)
    return resgatadas


def _recompensa_faixa_para(event, player, character_id, indice):
    reward = recompensa_faixa_coletiva(event, indice)
    if not player:
        return reward
    # A faixa de 100% mantém a mesma chave do antigo prêmio coletivo.
    chave = f"{event.get('_id')}:{character_id}:collective"
    if indice != len(FAIXAS_COLETIVAS) - 1:
        chave += f":{indice + 1}"
    return _resolve_skill_tome_markers(reward, player, chave)


def _event_rewards_for_player(event, player=None, character_id=None):
    """Return invasion rewards with a class tome marker, personalized when possible."""
    rewards = deepcopy(event.get("rewards") or [])
    if str(event.get("event_key", "")).startswith("invasao-sombria-") and rewards:
        last_items = rewards[-1].setdefault("items", [])
        if not any(item.get("item_id") == "tomo_habilidade_classe" for item in last_items):
            last_items.append({"item_id": "tomo_habilidade_classe", "quantity": 1})
    if player:
        stable_character = str(character_id or player.get("_id") or "")
        for index, reward in enumerate(rewards):
            rewards[index] = _resolve_skill_tome_markers(
                reward,
                player,
                f"{event.get('_id')}:{stable_character}:tier:{index + 1}",
            )
    return rewards


def _resolve_skill_tome_markers(reward, player, stable_key):
    """Replace generic event markers with real learnable tome IDs."""
    from modules.skill_tome_rewards import CLASS_SKILL_TOME_MARKER, resolve_class_skill_tome

    resolved = deepcopy(reward or {})
    resolved_items = []
    for item in resolved.get("items", []):
        if item.get("item_id") != CLASS_SKILL_TOME_MARKER:
            resolved_items.append(item)
            continue
        tome_id = resolve_class_skill_tome(player, stable_key)
        if tome_id:
            resolved_items.append({**item, "item_id": tome_id})
    resolved["items"] = resolved_items
    return resolved


def ranking(event_id, page=1, page_size=20):
    doc = EVENTS.find_one({"_id": _event_id(event_id)}, {"_id": 1})
    if not doc:
        raise EventError("Evento não encontrado.")
    page, page_size = max(1, int(page)), min(50, max(1, int(page_size)))
    rows = list(PARTICIPANTS.find({"event_id": doc["_id"], "points": {"$gt": 0}}, {"character_id": 1, "character_name": 1, "points": 1}).sort([("points", -1), ("updated_at", 1)]).skip((page - 1) * page_size).limit(page_size))
    return {"page": page, "page_size": page_size, "total": PARTICIPANTS.count_documents({"event_id": doc["_id"], "points": {"$gt": 0}}), "entries": [{"rank": (page - 1) * page_size + i + 1, "name": row.get("character_name", "Aventureiro"), "points": int(row.get("points", 0))} for i, row in enumerate(rows)]}


def contribute(character_id, action_key, kind, *, character_name="Aventureiro", origin="manual", battle_id=None, corruption_event_id=None, onda=None):
    """Award points once; all writes for an action are committed atomically."""
    ensure_indexes()
    now = utcnow()
    action_key = str(action_key or "")
    if not action_key or len(action_key) > 200:
        return None
    close_expired_events(now)
    player = users_collection.find_one({"_id": ObjectId(str(character_id))}, {"level": 1, "character_name": 1})
    if not player:
        return None
    session = EVENTS.database.client.start_session()
    result = {"awards": [], "duplicate": False}
    def txn(s):
        nonlocal result
        active_events = list(EVENTS.find({"state": "active", "starts_at": {"$lte": now}, "ends_at": {"$gt": now}}, session=s).sort("starts_at", -1))
        awards = []
        daily_key = now.strftime("%Y-%m-%d")
        for event in active_events:
            # Chefe da invasão dos portões conta no Portal Sombrio pela onda,
            # sem depender da regra salva no evento nem de monstro corrompido.
            chefe_invasao = kind == "event_boss" and origin == "invasion_raid" and onda is not None and usa_meta_justa(event)
            if not chefe_invasao and (kind not in event.get("rules", {}) or int(event.get("rules", {}).get(kind, 0)) <= 0):
                continue
            corruption = event.get("corruption")
            if not isinstance(corruption, dict) and str(event.get("event_key", "")).startswith("invasao-sombria-"):
                corruption = {"enabled": True, "chance": DEFAULT_CORRUPTION["chance"]}
            is_invasion = isinstance(corruption, dict) and corruption.get("enabled")
            if is_invasion and not chefe_invasao:
                # A invasão só progride com monstros que o servidor marcou
                # como corrompidos para este evento específico.
                if str(event["_id"]) != str(corruption_event_id or ""):
                    continue
            if int(player.get("level", 1) or 1) < int(event.get("min_level", 1)):
                continue
            # The same server-validated activity may contribute to each active event.
            contribution_id = sha256(f"{event['_id']}:{character_id}:{action_key}".encode()).hexdigest()
            if CONTRIBUTIONS.find_one({"_id": contribution_id}, session=s):
                continue
            pkey = {"event_id": event["_id"], "character_id": str(character_id)}
            participant = PARTICIPANTS.find_one(pkey, session=s)
            current_today = int((participant or {}).get("points_today", 0)) if (participant or {}).get("day_key") == daily_key else 0
            amount = pontos_chefe_invasao(onda) if chefe_invasao else pontos_da_acao(event, kind, current_today)
            CONTRIBUTIONS.insert_one({"_id": contribution_id, "event_id": event["_id"], "character_id": str(character_id), "action_key": action_key, "kind": kind, "points_awarded": amount, "origin": origin, "battle_id": str(battle_id) if battle_id else None, "created_at": now}, session=s)
            if not participant:
                PARTICIPANTS.insert_one({**pkey, "character_name": str(player.get("character_name") or character_name)[:80], "points": 0, "points_today": 0, "day_key": daily_key, "claimed_tiers": [], "collective_claimed": False, "created_at": now}, session=s)
                EVENTS.update_one({"_id": event["_id"]}, {"$inc": {"participant_count": 1}}, session=s)
            participant_update = {
                "$set": {"day_key": daily_key, "updated_at": now, "character_name": str(player.get("character_name") or character_name)[:80]},
                "$inc": {"points": amount},
            }
            if (participant or {}).get("day_key") == daily_key:
                participant_update["$inc"]["points_today"] = amount
            else:
                participant_update["$set"]["points_today"] = amount
            PARTICIPANTS.update_one(pkey, participant_update, session=s)
            updated = EVENTS.find_one_and_update({"_id": event["_id"]}, {"$inc": {"global_points": amount}, "$set": {"updated_at": now}}, return_document=ReturnDocument.AFTER, session=s)
            if usa_meta_justa(updated) and not updated.get("global_completed_at"):
                nova_meta = meta_justa_do_evento(updated)
                if nova_meta > int(updated.get("global_goal", 0)):
                    EVENTS.update_one({"_id": event["_id"]}, {"$set": {"global_goal": nova_meta}}, session=s)
                    updated["global_goal"] = nova_meta
            if usa_meta_justa(updated):
                novas_faixas = [
                    i for i in faixas_coletivas_alcancadas(updated.get("global_points", 0), updated["global_goal"])
                    if i not in (updated.get("collective_tiers_reached") or [])
                ]
                if novas_faixas:
                    EVENTS.update_one({"_id": event["_id"]}, {"$addToSet": {"collective_tiers_reached": {"$each": novas_faixas}}}, session=s)
            if updated.get("global_points", 0) >= updated["global_goal"] and not updated.get("global_completed_at"):
                EVENTS.update_one({"_id": event["_id"], "global_completed_at": None}, {"$set": {"global_completed_at": now}}, session=s)
            awards.append({"awarded": amount, "event_id": str(event["_id"])})
        result = {"awards": awards, "duplicate": not awards and bool(active_events)}
    try:
        session.with_transaction(txn)
    except Exception as exc:
        if exc.__class__.__name__ == "DuplicateKeyError":
            result["duplicate"] = True
            return result
        raise
    finally:
        session.end_session()
    return result


def _apply_reward(player, reward):
    from modules.player.inventory import add_item_to_inventory, add_gold
    if reward.get("gold"):
        add_gold(player, int(reward["gold"]))
    for item in reward.get("items", []):
        add_item_to_inventory(player, item["item_id"], int(item["quantity"]))


def claim_reward(character_id, event_id, *, tier=None, collective=False, collective_tier=None):
    ensure_indexes()
    event_oid = _event_id(event_id)
    session = EVENTS.database.client.start_session()
    outcome = {}
    now = utcnow()
    def txn(s):
        nonlocal outcome
        event = EVENTS.find_one({"_id": event_oid}, session=s)
        if not event:
            raise EventError("Evento não encontrado.")
        pkey = {"event_id": event_oid, "character_id": str(character_id)}
        participant = PARTICIPANTS.find_one(pkey, session=s)
        if not participant:
            raise EventError("Você ainda não contribuiu para este evento.")
        if collective and usa_meta_justa(event):
            ultima = len(FAIXAS_COLETIVAS) - 1
            try:
                index = int(collective_tier) - 1 if collective_tier is not None else ultima
            except (TypeError, ValueError):
                raise EventError("Faixa coletiva inválida.")
            if index < 0 or index > ultima:
                raise EventError("Faixa coletiva inválida.")
            if index not in faixas_coletivas_do_evento(event) or participant.get("points", 0) < event.get("collective_min_points", 1):
                raise EventError("Essa faixa coletiva ainda não está disponível para você.")
            if index in _faixas_coletivas_resgatadas(participant):
                raise EventError("Recompensa coletiva já resgatada.")
            player = users_collection.find_one({"_id": ObjectId(str(character_id))}, session=s)
            if not player:
                raise EventError("Personagem não encontrado.")
            reward = _recompensa_faixa_para(event, player, character_id, index)
            from modules.player.inventory import can_add_bundle
            fits, bag_error, _ = can_add_bundle(player, reward.get("items", []))
            if not fits:
                raise EventError(f"{bag_error} Libere espaço na mochila e resgate novamente.")
            filtro = {**pkey, "collective_claimed_tiers": {"$ne": index}, "points": {"$gte": event.get("collective_min_points", 1)}}
            mudanca = {"$addToSet": {"collective_claimed_tiers": index}, "$set": {"updated_at": now}}
            if index == ultima:
                filtro["collective_claimed"] = {"$ne": True}
                mudanca["$set"]["collective_claimed"] = True
            updated = PARTICIPANTS.update_one(filtro, mudanca, session=s)
        elif collective:
            if not event.get("global_completed_at") or participant.get("points", 0) < event.get("collective_min_points", 1):
                raise EventError("A recompensa coletiva ainda não está disponível para você.")
            if participant.get("collective_claimed"):
                raise EventError("Recompensa coletiva já resgatada.")
            player = users_collection.find_one({"_id": ObjectId(str(character_id))}, session=s)
            if not player:
                raise EventError("Personagem não encontrado.")
            reward = _resolve_skill_tome_markers(
                event["collective_reward"],
                player,
                f"{event.get('_id')}:{character_id}:collective",
            )
            from modules.player.inventory import can_add_bundle
            fits, bag_error, _ = can_add_bundle(player, reward.get("items", []))
            if not fits:
                raise EventError(f"{bag_error} Libere espaço na mochila e resgate novamente.")
            updated = PARTICIPANTS.update_one({**pkey, "collective_claimed": {"$ne": True}, "points": {"$gte": event["collective_min_points"]}}, {"$set": {"collective_claimed": True, "updated_at": now}}, session=s)
        else:
            index = int(tier) - 1
            if index < 0 or index >= len(event["tiers"]):
                raise EventError("Marco de recompensa inválido.")
            threshold = event["tiers"][index]
            player = users_collection.find_one({"_id": ObjectId(str(character_id))}, session=s)
            if not player:
                raise EventError("Personagem não encontrado.")
            rewards = _event_rewards_for_player(event, player, character_id)
            reward = rewards[index]
            from modules.player.inventory import can_add_bundle
            fits, bag_error, _ = can_add_bundle(player, reward.get("items", []))
            if not fits:
                raise EventError(f"{bag_error} Libere espaço na mochila e resgate novamente.")
            updated = PARTICIPANTS.update_one({**pkey, "points": {"$gte": threshold}, "claimed_tiers": {"$ne": index}}, {"$addToSet": {"claimed_tiers": index}, "$set": {"updated_at": now}}, session=s)
        if updated.modified_count != 1:
            raise EventError("Recompensa ainda bloqueada ou já resgatada.")
        _apply_reward(player, reward)
        users_collection.update_one({"_id": player["_id"]}, {"$set": {"inventory": player.get("inventory", {}), "gold": player.get("gold", 0)}}, session=s)
        outcome = {"success": True, "reward": reward, "gold": player.get("gold", 0)}
    try:
        session.with_transaction(txn)
    finally:
        session.end_session()
    return outcome
