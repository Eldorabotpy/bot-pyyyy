# modules/events/dimensional_habilidades.py
"""Habilidades de classe na Fenda Dimensional com as regras do combate normal.

A Fenda tinha uma conta de habilidade própria que ignorava raridade, efeitos
especiais e a legião do Necromante. Aqui ela passa a usar as mesmas peças do
combate do mapa e da Invasão:

- dano: modules.combat.combat_engine.processar_acao_combate (raridade, nível,
  vários golpes, crítico, penetração, execução) e o roubo de vida do mapa;
- suporte: as contas de cura, mana e bênção de modules.player.stats;
- Necromante: modules.combat.necromante_habilidades e legiao_necromante
  (legião salva no personagem, Explosão de Cadáver, Maldição, Armadura de
  Ossos, Praga, Toque Vampírico, Colheita de Almas e Filactéria).

Só funciona habilidade equipada no herói. Contra habilidades físicas, a
defesa dos inimigos da Fenda conta 32%, como já contava na Fenda; sem isso
as classes físicas quase não feririam o chefe (o dano físico do combate
normal desconta a defesa inteira).

A Maldição cai no inimigo escolhido (a Fenda tem vários): fica em
inimigo["maldicao_necro"], reduz a defesa dele contra todos os heróis, o
ataque dele (lendária) e a cura que ele recebe. O escudo de ossos e a praga
ficam em jogador["necro"]; o escudo dos aliados, em jogador["escudo_ossos"].
A legião fica em evento["legioes"][id] e é gravada no personagem a cada
mudança, como na Invasão.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

FATOR_DEFESA_FISICA_FENDA = 0.32


# ---------------------------------------------------------------------------
# Acesso ao personagem (substituído nos testes)
# ---------------------------------------------------------------------------

def _buscar_ficha(user_id) -> Optional[dict]:
    from bson import ObjectId
    from modules.player.core import users_collection

    try:
        return users_collection.find_one({"_id": ObjectId(str(user_id))})
    except Exception:
        return None


def _salvar_legiao(estado: dict, jogador: dict, user_id) -> None:
    """Acerta a lista com o número de esqueletos e grava no personagem."""
    from modules.combat import legiao_necromante

    try:
        from modules.player.core import users_collection

        lista = legiao_necromante.sincronizar(
            estado.get("lista") or [], estado.get("esqueletos", 0), jogador.get("hp_max") or jogador.get("hp") or 1
        )
        estado["lista"] = lista
        legiao_necromante.salvar_lista(users_collection, user_id, lista)
    except Exception:
        import logging
        logging.getLogger(__name__).exception("Fenda: falha ao salvar a legião")


def _invocar(estado: dict, efeito: dict, user_id, pdata: dict) -> tuple[int, str]:
    from modules.combat import legiao_necromante
    from modules.player.core import users_collection

    return legiao_necromante.invocar(estado, efeito, users_collection, user_id, pdata)


def _stats_de_combate(pdata: dict) -> dict:
    from modules.player.combat_stats import get_combat_stats_sync

    return dict(get_combat_stats_sync(pdata) or {})


def _rodar(coro):
    from modules.player.combat_stats import _run_async_sync

    return _run_async_sync(coro)


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------

def _engine():
    from modules.events import dimensional_boss_engine as engine

    return engine


def _erro(texto: str) -> Dict[str, Any]:
    return {"success": False, "error": texto}


def skills_equipadas(pdata: dict | None) -> set:
    bruto = (pdata or {}).get("equipped_skills") or (pdata or {}).get("skills_equipadas") or {}
    valores = bruto.values() if isinstance(bruto, dict) else (bruto if isinstance(bruto, list) else [])
    saida = set()
    for valor in valores:
        if isinstance(valor, dict):
            valor = valor.get("id") or valor.get("skill_id")
        if valor:
            saida.add(str(valor))
    return saida


def eh_necromante(jogador: dict | None) -> bool:
    from modules.combat.necromante_habilidades import eh_linha_necromante

    return eh_linha_necromante((jogador or {}).get("classe"))


def _sala(evento: dict) -> dict:
    """Os heróis da Fenda no formato que as funções do Necromante esperam."""
    return {"herois": evento.setdefault("jogadores", {})}


def _estado_necro(jogador: dict) -> dict:
    estado = jogador.get("necro")
    if not isinstance(estado, dict):
        estado = {}
        jogador["necro"] = estado
    return estado


def legiao(evento: dict, user_id: str, pdata: dict | None = None) -> Optional[dict]:
    """Legião deste herói na Fenda; começa com a legião salva no personagem."""
    from modules.combat import legiao_necromante

    jogador = (evento.get("jogadores") or {}).get(user_id)
    if not jogador or not eh_necromante(jogador):
        return None
    legioes = evento.setdefault("legioes", {})
    if user_id not in legioes:
        if pdata is None:
            pdata = _buscar_ficha(user_id)
        legiao_necromante.estado_raid(evento, user_id, pdata)
    return legioes.get(user_id)


def _skill_nome(skill: dict, skill_id: str) -> str:
    return str(skill.get("display_name") or skill.get("name") or skill_id.replace("_", " ").title())


def _alvo_valido(evento: dict, alvo: dict | None) -> bool:
    engine = _engine()
    if not engine.inimigo_esta_vivo(alvo):
        return False
    return not (alvo.get("tipo") == "boss" and engine.boss_esta_protegido(evento))


def _primeiro_alvo_valido(evento: dict, preferido: str | None = None) -> Optional[dict]:
    inimigos = evento.get("inimigos") or {}
    alvo = inimigos.get(str(preferido or ""))
    if _alvo_valido(evento, alvo):
        return alvo
    for inimigo in inimigos.values():
        if _alvo_valido(evento, inimigo):
            return inimigo
    return None


def _anim(evento: dict, user_id: str, jogador: dict, **dados) -> None:
    evento.setdefault("_animacoes_rodada", []).append({
        "ator_tipo": "jogador",
        "ator_id": user_id,
        "autor_id": user_id,
        "autor_nome": jogador.get("nome", "Herói"),
        "is_inimigo": False,
        **dados,
    })


def _participacao(evento: dict, user_id: str) -> dict:
    return evento.setdefault("participacao", {}).setdefault(user_id, {"dano": 0, "cura": 0, "rodadas": 0})


def _ferir_inimigo(evento: dict, alvo: dict, dano: int) -> int:
    hp = int(alvo.get("hp", 0) or 0)
    dano = max(0, min(hp, int(dano or 0)))
    alvo["hp"] = hp - dano
    if alvo["hp"] <= 0:
        alvo["vivo"] = False
        _engine()._log(evento, f"{alvo.get('nome', 'Inimigo')} foi derrotado!", "morte")
    return dano


def _stats_alvo(alvo: dict) -> dict:
    from modules.combat import necromante_habilidades as necro_hab

    stats = {
        "hp": int(alvo.get("hp", 1) or 1),
        "max_hp": int(alvo.get("hp_max", alvo.get("hp", 1)) or 1),
        "attack": int(alvo.get("attack", 10) or 10),
        "defense": int(int(alvo.get("defense", 0) or 0) * FATOR_DEFESA_FISICA_FENDA),
        "initiative": int(alvo.get("initiative", 1) or 1),
        "luck": int(alvo.get("luck", 0) or 0),
    }
    return necro_hab.mob_amaldicoado(stats, None, alvo)


def _gastar(jogador: dict, skill: dict, skill_id: str, raridade: str) -> None:
    from modules.cooldowns import aplicar_cooldown

    custo = int(skill.get("mana_cost", skill.get("mp_cost", 0)) or 0)
    jogador["mp"] = max(0, int(jogador.get("mp", 0) or 0) - custo)
    holder = {"cooldowns": dict(jogador.get("cooldowns") or {})}
    aplicar_cooldown(holder, skill_id, raridade)
    jogador["cooldowns"] = holder["cooldowns"]


# ---------------------------------------------------------------------------
# Ação do herói
# ---------------------------------------------------------------------------

def usar_habilidade(evento: dict, user_id: str, alvo_id: str, skill_id: str) -> Dict[str, Any]:
    """Valida e aplica a habilidade. Erro não gasta a ação do herói."""
    from modules.combat import necromante_habilidades as necro_hab
    from modules.game_data.skills import SKILL_DATA
    from modules.player.stats import _get_skill_data_mesclada, _get_skill_rarity, _is_skill_suporte
    from modules.skill_progression import is_evolution_skill, skill_is_available_to_class

    engine = _engine()
    jogador = (evento.get("jogadores") or {}).get(user_id)
    skill_id_real = engine._resolver_skill_id_dimensional(str(skill_id or ""))
    if skill_id_real not in SKILL_DATA:
        return _erro("Skill inválida ou não encontrada.")

    pdata = _buscar_ficha(user_id)
    if not pdata:
        return _erro("Ficha do herói não encontrada.")

    if skill_id_real not in skills_equipadas(pdata):
        return _erro("Essa habilidade não está equipada no seu herói.")

    skill = _get_skill_data_mesclada(pdata, skill_id_real) or {}
    nome_skill = _skill_nome(skill, skill_id_real)
    if str(skill.get("type") or "active").lower() == "passive":
        return _erro("Skill passiva não pode ser usada manualmente.")

    classe = str(pdata.get("class") or pdata.get("class_key") or pdata.get("classe") or "")
    if is_evolution_skill(skill_id_real) and not skill_is_available_to_class(classe, skill_id_real):
        return _erro("Essa habilidade ainda não foi liberada pela evolução da sua classe.")

    recarga = int((jogador.get("cooldowns") or {}).get(skill_id_real, 0) or 0)
    if recarga > 0:
        return _erro(f"{nome_skill} em recarga por {recarga} turno(s).")

    custo = int(skill.get("mana_cost", skill.get("mp_cost", 0)) or 0)
    if int(jogador.get("mp", 0) or 0) < custo:
        return _erro(f"Mana insuficiente. Precisa de {custo} MP.")

    raridade = _get_skill_rarity(pdata, skill_id_real)
    contexto = {
        "evento": evento, "user_id": user_id, "jogador": jogador, "pdata": pdata,
        "skill": skill, "skill_id": skill_id_real, "nome_skill": nome_skill, "raridade": raridade,
    }

    if necro_hab.eh_habilidade_de_efeito(skill):
        return _usar_efeito_necro(contexto, alvo_id)
    if _is_skill_suporte(skill):
        return _usar_suporte(contexto, alvo_id)
    return _usar_dano(contexto, alvo_id)


def _validar_alvo(evento: dict, alvo_id: str) -> tuple[Optional[dict], Optional[str]]:
    engine = _engine()
    alvo = (evento.get("inimigos") or {}).get(str(alvo_id or ""))
    if not alvo:
        return None, "Alvo inválido."
    if not engine.inimigo_esta_vivo(alvo):
        return None, "Este alvo já foi derrotado."
    if alvo.get("tipo") == "boss" and engine.boss_esta_protegido(evento):
        return None, "O boss está protegido pelos lacaios. Derrote os lacaios primeiro."
    return alvo, None


def _usar_dano(ctx: dict, alvo_id: str) -> Dict[str, Any]:
    from modules.combat import necromante_habilidades as necro_hab
    from modules.combat.combat_engine import processar_acao_combate
    from modules.player.stats import _aplicar_golpes_combate

    evento, user_id, jogador, pdata = ctx["evento"], ctx["user_id"], ctx["jogador"], ctx["pdata"]
    skill, skill_id, nome_skill = ctx["skill"], ctx["skill_id"], ctx["nome_skill"]
    engine = _engine()

    alvo, erro = _validar_alvo(evento, alvo_id)
    if erro:
        return _erro(erro)

    estado_legiao = legiao(evento, user_id, pdata) or {}
    detonados, bonus_explosao = necro_hab.preparar_explosao(skill, estado_legiao)
    overrides = {"damage_mult_add": bonus_explosao} if bonus_explosao else None

    stats = _stats_de_combate(pdata)
    stats["max_hp"] = int(jogador.get("hp_max", stats.get("max_hp", 1)) or 1)
    stats["max_mana"] = int(jogador.get("mp_max", stats.get("max_mana", 1)) or 1)
    ficha_luta = dict(pdata)
    ficha_luta["cooldowns"] = dict(jogador.get("cooldowns") or {})
    hp = int(jogador.get("hp", 0) or 0)
    mp = int(jogador.get("mp", 0) or 0)

    resultado = _rodar(processar_acao_combate(
        ficha_luta, stats, _stats_alvo(alvo), skill_id, hp, mp, passive_overrides=overrides,
    )) or {}
    mp_depois = int(resultado.get("attacker_mp_left", mp) or 0)
    if not resultado.get("hits") and mp_depois >= mp and int(resultado.get("total_damage", 0) or 0) <= 0:
        mensagens = resultado.get("log_messages") or []
        return _erro(str(mensagens[0]) if mensagens else f"{nome_skill} não pôde ser usada.")

    jogador["cooldowns"] = dict(ficha_luta.get("cooldowns") or {})
    nome = jogador.get("nome", "Herói")
    abatidos: List[str] = []
    participacao = _participacao(evento, user_id)
    participacao["rodadas"] = int(participacao.get("rodadas", 0) or 0) + 1

    if detonados and estado_legiao:
        restantes = necro_hab.detonar(estado_legiao, detonados)
        _salvar_legiao(estado_legiao, jogador, user_id)
        texto = f"💥 {nome} detonou {detonados} esqueleto(s) com a Explosão de Cadáver. Legião: {restantes}."
        engine._log(evento, texto)
        _anim(evento, user_id, jogador, acao="invocacao", legiao="detonar", detonados=detonados,
              esqueletos=restantes, dano=0, texto=texto)

    hp_alvo_antes = int(alvo.get("hp", 0) or 0)
    hp, mp_depois, hp_alvo, logs = _aplicar_golpes_combate(resultado, stats, hp, mp_depois, hp_alvo_antes)
    jogador["hp"] = hp
    jogador["mp"] = mp_depois
    dano_total = _ferir_inimigo(evento, alvo, hp_alvo_antes - hp_alvo)
    participacao["dano"] = int(participacao.get("dano", 0) or 0) + dano_total
    if not engine.inimigo_esta_vivo(alvo):
        abatidos.append(str(alvo.get("id")))

    primeiro = True
    for item in logs:
        texto_golpe = str(item.get("texto") or "")
        if primeiro and item.get("is_attack_event"):
            texto_golpe = f"{nome} usou {nome_skill} em {alvo.get('nome', 'inimigo')}: {texto_golpe}"
            primeiro = False
        engine._log(evento, texto_golpe)
        _anim(
            evento, user_id, jogador,
            acao="magia" if item.get("is_attack_event") else "efeito",
            skill_id=skill_id, skill_nome=nome_skill,
            anim_effect=skill.get("anim_effect", "") if item.get("is_attack_event") else "",
            tipo_skill=str(skill.get("type") or "active"),
            alvo_tipo="inimigo", alvo_id=str(alvo.get("id", "")), alvo_nome=alvo.get("nome", "inimigo"),
            dano=int(item.get("dano", 0) or 0), critico=bool(item.get("critico")),
            novo_hp=item.get("mob_hp_apos_golpe"), golpe=item.get("golpe"), total_hits=item.get("total_hits"),
            texto=texto_golpe, is_attack_event=bool(item.get("is_attack_event")),
        )

    efeitos = skill.get("effects") or {}
    if efeitos.get("aoe") or efeitos.get("single_target") is False:
        for outro in list((evento.get("inimigos") or {}).values()):
            if outro is alvo or not _alvo_valido(evento, outro):
                continue
            ficha_area = dict(pdata)
            ficha_area["cooldowns"] = {}
            extra = _rodar(processar_acao_combate(
                ficha_area, stats, _stats_alvo(outro), skill_id, hp, 10 ** 9, passive_overrides=overrides,
            )) or {}
            dano = _ferir_inimigo(evento, outro, sum(int(h.get("damage", 0) or 0) for h in extra.get("hits") or []))
            participacao["dano"] = int(participacao.get("dano", 0) or 0) + dano
            texto = f"{nome_skill} atingiu {outro.get('nome', 'inimigo')}: {dano} de dano."
            engine._log(evento, texto)
            _anim(evento, user_id, jogador, acao="magia", skill_id=skill_id, skill_nome=nome_skill,
                  anim_effect=skill.get("anim_effect", ""), alvo_tipo="inimigo", alvo_id=str(outro.get("id", "")),
                  alvo_nome=outro.get("nome", "inimigo"), dano=dano, novo_hp=outro.get("hp"),
                  texto=texto, is_attack_event=True)
            dano_total += dano
            if not engine.inimigo_esta_vivo(outro):
                abatidos.append(str(outro.get("id")))

    cura = necro_hab.cura_vampirica(skill, dano_total)
    if cura:
        cura = max(0, min(cura, int(jogador.get("hp_max", 1) or 1) - int(jogador.get("hp", 0) or 0)))
        if cura:
            jogador["hp"] = int(jogador.get("hp", 0) or 0) + cura
            texto = f"🦇 Toque Vampírico: {nome} recuperou {cura} HP."
            engine._log(evento, texto, "suporte")
            _anim(evento, user_id, jogador, acao="cura", cura=cura, dano=0, texto=texto)

    pos_acao(evento, user_id, str(alvo.get("id")), skill=skill, mana_gasta=True,
             abatidos=abatidos, pdata=pdata)
    return {"success": True}


def _usar_efeito_necro(ctx: dict, alvo_id: str) -> Dict[str, Any]:
    from modules.combat import necromante_habilidades as necro_hab

    evento, user_id, jogador, pdata = ctx["evento"], ctx["user_id"], ctx["jogador"], ctx["pdata"]
    skill, skill_id, nome_skill = ctx["skill"], ctx["skill_id"], ctx["nome_skill"]
    engine = _engine()
    efeitos = necro_hab.efeitos_da_skill(skill)

    alvo = None
    if efeitos.get("necro_maldicao") or efeitos.get("necro_praga"):
        alvo, erro = _validar_alvo(evento, alvo_id)
        if erro:
            return _erro(erro)

    _gastar(jogador, skill, skill_id, ctx["raridade"])
    estado = _estado_necro(jogador)

    if efeitos.get("necro_maldicao"):
        texto = necro_hab.aplicar_maldicao(skill, {}, alvo, user_id)
        texto = f"{texto} Alvo: {alvo.get('nome', 'inimigo')}."
        efeito = "maldicao"
    elif efeitos.get("necro_praga"):
        texto = necro_hab.aplicar_praga(skill, estado)
        estado["praga"]["alvo"] = str(alvo.get("id"))
        texto = f"{texto} Alvo: {alvo.get('nome', 'inimigo')}."
        efeito = "praga"
    else:
        estado_legiao = legiao(evento, user_id, pdata) or {}
        estado["esqueletos"] = int(estado_legiao.get("esqueletos", 0) or 0)
        texto = necro_hab.aplicar_armadura(skill, estado, int(jogador.get("hp_max", 1) or 1), _sala(evento), user_id)
        efeito = "armadura"

    texto = f"{jogador.get('nome', 'Herói')}: {texto}"
    engine._log(evento, texto, "suporte")
    _anim(evento, user_id, jogador, acao="necro_efeito", necro=efeito, skill_id=skill_id, skill_nome=nome_skill,
          anim_effect=skill.get("anim_effect", ""), tipo_skill="active",
          alvo_tipo="inimigo" if alvo else "jogador", alvo_id=str((alvo or {}).get("id") or user_id),
          escudo=int((estado.get("escudo") or {}).get("valor", 0) or 0), dano=0, texto=texto)
    participacao = _participacao(evento, user_id)
    participacao["rodadas"] = int(participacao.get("rodadas", 0) or 0) + 1

    pos_acao(evento, user_id, str((alvo or {}).get("id") or ""), skill=skill, mana_gasta=False, pdata=pdata)
    return {"success": True}


def _usar_suporte(ctx: dict, alvo_id: str) -> Dict[str, Any]:
    from modules.player.stats import _calcular_cura_suporte, _calcular_mana_suporte, _nome_buff_suporte

    evento, user_id, jogador = ctx["evento"], ctx["user_id"], ctx["jogador"]
    skill, skill_id, nome_skill = ctx["skill"], ctx["skill_id"], ctx["nome_skill"]
    engine = _engine()
    efeitos = skill.get("effects") or {}

    _gastar(jogador, skill, skill_id, ctx["raridade"])

    jogadores = evento.get("jogadores") or {}
    vivos = [uid for uid, j in jogadores.items() if engine.jogador_esta_vivo(j)]
    tem_party = any(chave in efeitos for chave in ("party_heal", "party_mana", "party_buff"))
    if efeitos.get("self_heal_percent") and not tem_party:
        alvos = [user_id]
    elif efeitos.get("target") == "ally":
        if str(alvo_id or "") in vivos:
            alvos = [str(alvo_id)]
        else:
            alvos = [min(vivos or [user_id], key=lambda uid: int(jogadores[uid].get("hp", 0) or 0)
                         / max(1, int(jogadores[uid].get("hp_max", 1) or 1)))]
    else:
        alvos = vivos or [user_id]

    cura_def = efeitos.get("party_heal") if isinstance(efeitos.get("party_heal"), dict) else None
    mana_def = efeitos.get("party_mana") if isinstance(efeitos.get("party_mana"), dict) else None
    buff_def = efeitos.get("party_buff") if isinstance(efeitos.get("party_buff"), dict) else None
    if not cura_def and (efeitos.get("heal_type") or efeitos.get("heal_scale") or efeitos.get("amount_percent_max_hp")):
        cura_def = efeitos
    potencia = float(skill.get("skill_level_multiplier", 1.0) or 1.0)
    caster = {
        "max_hp": int(jogador.get("hp_max", 1) or 1),
        "magic_attack": int(jogador.get("magic_attack", 0) or 0),
        "attack": int(jogador.get("attack", 0) or 0),
        "defense": int(jogador.get("defense", 0) or 0),
    }

    total_cura = 0
    total_mana = 0
    nomes = []
    for uid in alvos:
        aliado = jogadores.get(uid) or {}
        hp_max = int(aliado.get("hp_max", 1) or 1)
        mp_max = int(aliado.get("mp_max", 1) or 1)
        cura = _calcular_cura_suporte(cura_def or {}, caster, {"max_hp": hp_max}, potencia)
        mana = _calcular_mana_suporte(mana_def or {}, {"max_mana": mp_max}, potencia)
        if efeitos.get("self_heal_percent") and uid == user_id:
            cura += int(hp_max * float(efeitos.get("self_heal_percent", 0) or 0) * potencia)
        hp = int(aliado.get("hp", 0) or 0)
        mp = int(aliado.get("mp", 0) or 0)
        aliado["hp"] = min(hp_max, hp + max(0, cura))
        aliado["mp"] = min(mp_max, mp + max(0, mana))
        total_cura += aliado["hp"] - hp
        total_mana += aliado["mp"] - mp
        nomes.append(str(aliado.get("nome", "aliado")))

    partes = []
    if total_cura > 0:
        partes.append(f"curou {total_cura} HP")
    if total_mana > 0:
        partes.append(f"restaurou {total_mana} MP")
    if buff_def:
        partes.append(f"aplicou {_nome_buff_suporte(buff_def)}")
    if not partes:
        partes.append("conjurou suporte")
    alvo_txt = "o grupo" if len(nomes) > 2 else (", ".join(nomes) or "o grupo")
    texto = f"✨ {jogador.get('nome', 'Herói')} usou {nome_skill} em {alvo_txt}: " + " / ".join(partes) + "."
    engine._log(evento, texto, "suporte")
    _anim(evento, user_id, jogador, acao="skill_suporte", skill_id=skill_id, skill_nome=nome_skill,
          anim_effect=skill.get("anim_effect", ""), tipo_skill="support", alvo_tipo="grupo", alvo_id=user_id,
          dano=0, cura=total_cura, mana=total_mana, critico=False, texto=texto)

    participacao = _participacao(evento, user_id)
    participacao["cura"] = int(participacao.get("cura", 0) or 0) + total_cura
    participacao["rodadas"] = int(participacao.get("rodadas", 0) or 0) + 1

    pos_acao(evento, user_id, "", skill=skill, mana_gasta=False, pdata=ctx["pdata"])
    return {"success": True}


# ---------------------------------------------------------------------------
# Depois de cada ação (também do ataque básico): Necromante
# ---------------------------------------------------------------------------

def pos_acao(
    evento: dict,
    user_id: str,
    alvo_id: str,
    skill: dict | None = None,
    mana_gasta: bool = False,
    abatidos: List[str] | None = None,
    pdata: dict | None = None,
) -> None:
    """Praga, invocação, ataque da legião e Colheita de Almas, como no mapa."""
    from modules.combat import legiao_necromante
    from modules.combat import necromante_habilidades as necro_hab

    jogador = (evento.get("jogadores") or {}).get(user_id)
    if not jogador or not eh_necromante(jogador):
        return
    engine = _engine()
    nome = jogador.get("nome", "Herói")
    abatidos = list(abatidos or [])
    ataque_magico = int(jogador.get("magic_attack", 0) or jogador.get("attack", 0) or 0)
    if pdata is None:
        pdata = _buscar_ficha(user_id) or {}

    estado = _estado_necro(jogador)
    praga = estado.get("praga")
    if praga:
        alvo_praga = (evento.get("inimigos") or {}).get(str(praga.get("alvo") or ""))
        if engine.inimigo_esta_vivo(alvo_praga):
            dano, texto = necro_hab.tique_praga(estado, ataque_magico, int(alvo_praga.get("hp", 0) or 0))
            if dano:
                dano = _ferir_inimigo(evento, alvo_praga, dano)
                _participacao(evento, user_id)["dano"] += dano
                engine._log(evento, f"{texto} ({alvo_praga.get('nome', 'inimigo')})")
                _anim(evento, user_id, jogador, acao="necro_dano", necro="praga", alvo_tipo="inimigo",
                      alvo_id=str(alvo_praga.get("id")), dano=dano, novo_hp=alvo_praga.get("hp"), texto=texto)
                if not engine.inimigo_esta_vivo(alvo_praga):
                    abatidos.append(str(alvo_praga.get("id")))
        else:
            estado.pop("praga", None)

    estado_legiao = legiao(evento, user_id, pdata)
    efeito = legiao_necromante.efeito_invocacao(skill) if skill and mana_gasta else {}
    if efeito and estado_legiao is not None:
        invocados, texto = _invocar(estado_legiao, efeito, user_id, pdata)
        if invocados:
            _salvar_legiao(estado_legiao, jogador, user_id)
        engine._log(evento, f"{nome}: {texto}", "suporte")
        _anim(evento, user_id, jogador, acao="invocacao",
              legiao="invocar" if invocados else (estado_legiao.pop("aviso", None) or "aviso"),
              esqueletos=estado_legiao.get("esqueletos", 0), esqueletos_max=estado_legiao.get("maximo"),
              ectoplasma=estado_legiao.get("ectoplasma"), dano=0, texto=texto,
              anim_effect=legiao_necromante.ANIM_LEGIAO if invocados else "")

    if estado_legiao and int(estado_legiao.get("esqueletos", 0) or 0) > 0:
        alvo = _primeiro_alvo_valido(evento, alvo_id)
        if alvo:
            dano = legiao_necromante.dano_da_legiao(estado_legiao, ataque_magico, int(alvo.get("hp", 0) or 0))
            if dano > 0:
                dano = _ferir_inimigo(evento, alvo, dano)
                _participacao(evento, user_id)["dano"] += dano
                texto = (f"💀 A legião de {nome} ataca {alvo.get('nome', 'inimigo')}: -{dano} HP "
                         f"({estado_legiao['esqueletos']} esqueletos).")
                engine._log(evento, texto)
                _anim(evento, user_id, jogador, acao="legiao", legiao="ataque", alvo_tipo="inimigo",
                      alvo_id=str(alvo.get("id")), alvo_nome=alvo.get("nome"), dano=dano, novo_hp=alvo.get("hp"),
                      esqueletos=estado_legiao["esqueletos"], anim_effect=legiao_necromante.ANIM_LEGIAO,
                      texto=texto, is_attack_event=True)
                if not engine.inimigo_esta_vivo(alvo):
                    abatidos.append(str(alvo.get("id")))

    if abatidos:
        mp_max = int(jogador.get("mp_max", 0) or 0)
        mana = necro_hab.mana_da_colheita(pdata, mp_max)
        mana = max(0, min(mana * len(set(abatidos)), mp_max - int(jogador.get("mp", 0) or 0)))
        if mana:
            jogador["mp"] = int(jogador.get("mp", 0) or 0) + mana
            texto = f"🌒 Colheita de Almas: {nome} recuperou {mana} MP."
            engine._log(evento, texto, "suporte")
            _anim(evento, user_id, jogador, acao="necro_efeito", necro="colheita", mana=mana, dano=0, texto=texto)


# ---------------------------------------------------------------------------
# Turno dos inimigos
# ---------------------------------------------------------------------------

def atacante_amaldicoado(inimigo: dict) -> dict:
    from modules.combat import necromante_habilidades as necro_hab

    return necro_hab.atacante_amaldicoado(inimigo, None, inimigo)


def fator_cura_inimigo(inimigo: dict) -> float:
    """A Maldição reduz a cura que o inimigo amaldiçoado recebe."""
    maldicao = (inimigo or {}).get("maldicao_necro") or {}
    if int(maldicao.get("turnos", 0) or 0) <= 0:
        return 1.0
    return max(0.0, 1.0 - float(maldicao.get("cura", 0) or 0))


def defender_golpe(evento: dict, user_id: str, dano: int) -> tuple[int, List[str]]:
    """Armadura de Ossos e o esqueleto da frente seguram parte do golpe."""
    from modules.combat import legiao_necromante
    from modules.combat import necromante_habilidades as necro_hab

    jogador = (evento.get("jogadores") or {}).get(user_id) or {}
    textos = []
    dano, absorvido = necro_hab.absorver_dano(dano, jogador.get("necro"), _sala(evento), user_id)
    if absorvido:
        textos.append(f"🦴 A Armadura de Ossos de {jogador.get('nome', 'Herói')} absorveu {absorvido} de dano.")

    estado_legiao = legiao(evento, user_id) if eh_necromante(jogador) else None
    if dano > 0 and estado_legiao and estado_legiao.get("lista"):
        dano, aparado, caiu, resta = legiao_necromante.aparar_golpe(estado_legiao["lista"], dano)
        estado_legiao["esqueletos"] = len(estado_legiao["lista"])
        _salvar_legiao(estado_legiao, jogador, user_id)
        if caiu:
            textos.append(f"💀 Um esqueleto aparou {aparado} de dano e se desfez. Legião: {len(estado_legiao['lista'])}.")
        else:
            textos.append(f"🦴 Um esqueleto aparou {aparado} de dano ({resta} de vida restante).")
    return dano, textos


def ao_cair(evento: dict, user_id: str) -> List[str]:
    """Filactéria devolve o Necromante uma vez; se ele cair, metade da legião se desfaz."""
    from modules.combat import legiao_necromante
    from modules.combat import necromante_habilidades as necro_hab

    jogador = (evento.get("jogadores") or {}).get(user_id) or {}
    if not eh_necromante(jogador):
        return []
    pdata = _buscar_ficha(user_id) or {}
    hp_volta = necro_hab.tentar_filacteria(pdata, _estado_necro(jogador), int(jogador.get("hp_max", 1) or 1))
    if hp_volta:
        jogador["hp"] = hp_volta
        jogador["vivo"] = True
        return [f"☠️ Filactéria: a alma de {jogador.get('nome', 'Herói')} voltou ao corpo com {hp_volta} HP."]

    estado_legiao = legiao(evento, user_id, pdata)
    if estado_legiao and estado_legiao.get("lista"):
        perdidos = legiao_necromante.perder_metade(estado_legiao["lista"])
        estado_legiao["esqueletos"] = len(estado_legiao["lista"])
        _salvar_legiao(estado_legiao, jogador, user_id)
        if perdidos:
            return [f"💀 Na queda, {perdidos} esqueleto(s) se desfizeram. Legião: {len(estado_legiao['lista'])}."]
    return []


def fim_da_rodada(evento: dict) -> None:
    """Gasta 1 turno da Maldição e da Armadura de Ossos (menos no turno em que foram usadas)."""
    from modules.combat import necromante_habilidades as necro_hab

    engine = _engine()
    sala = _sala(evento)
    for user_id, jogador in list((evento.get("jogadores") or {}).items()):
        if not isinstance(jogador, dict):
            continue
        avisos = necro_hab.passar_turno(jogador.get("necro") or {}, sala, user_id)
        for aviso in avisos:
            engine._log(evento, f"{jogador.get('nome', 'Herói')}: {aviso}", "sistema")

    for inimigo in (evento.get("inimigos") or {}).values():
        maldicao = inimigo.get("maldicao_necro")
        if not maldicao:
            continue
        if maldicao.pop("novo", False):
            continue
        maldicao["turnos"] = int(maldicao.get("turnos", 0) or 0) - 1
        if maldicao["turnos"] <= 0:
            inimigo.pop("maldicao_necro", None)
            engine._log(evento, f"☠️ A Maldição da Decadência sobre {inimigo.get('nome', 'inimigo')} acabou.", "sistema")
