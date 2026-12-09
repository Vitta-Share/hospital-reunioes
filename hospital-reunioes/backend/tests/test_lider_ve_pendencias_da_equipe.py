"""O Líder vê as Pendências da Equipe (issue #2233; ADR 0126, decisões 4 a 7).

O organograma do cenário:

    Diretoria (Lara lidera, visão liberada)
      Gerência de Enfermagem
        UTI (Ana)                  dois níveis abaixo da Lara
    Outra Diretoria
      Farmácia (Bruno, Mario)      fora da Equipe da Lara

As Pendências: A001 da Ana na R1; A002 do Bruno na R1; A003 do Bruno com a
Ana de co-responsável na R2; A004 da Ana na N1, Reunião oculta do Núcleo.
Fabio facilita a R1. Mario tem a marca do hospital inteiro.

O recorte é o de verdade (`recorte_das_pendencias_de`) sobre o banco em
memória, com o Setor atual de quem responde lido na hora.
"""

from __future__ import annotations

import os
import sys
from datetime import UTC, date, datetime

import pytest
from fastapi import HTTPException

sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from banco_em_memoria import Banco  # noqa: E402

from app import dependencies  # noqa: E402
from app.models.schemas import AcaoPendenciaRequest, ComentarioCreate  # noqa: E402
from app.routers import comentarios as comentarios_router  # noqa: E402
from app.routers import pendencias as pendencias_router  # noqa: E402
from app.services.central_de_comando import ferramenta_pendencias  # noqa: E402
from app.services.painel_reunioes import montar_painel  # noqa: E402
from app.services.pendencias_consulta import consultar_pendencias  # noqa: E402

DIRETORIA, GERENCIA, UTI, OUTRA, FARMACIA = "S-DIR", "S-GER", "S-UTI", "S-OUT", "S-FAR"


def _pessoa(pid: str, nome: str, setor_id: str | None, perfil: str = "regular", marca: bool = False) -> dict:
    return {
        "id": pid,
        "nome_completo": nome,
        "setor_id": setor_id,
        "access_profile": perfil,
        "ve_hospital_inteiro": marca,
    }


LARA = _pessoa("L01", "Lara Líder", DIRETORIA)
ANA = _pessoa("A01", "Ana UTI", UTI)
BRUNO = _pessoa("B01", "Bruno Farmácia", FARMACIA)
MARIO = _pessoa("M01", "Mario Marca", FARMACIA, marca=True)
FABIO = _pessoa("F01", "Fabio Facilitador", FARMACIA)
ADMIN = _pessoa("S01", "Sara Admin", None, perfil="super_admin")
SECRETARIA = _pessoa("X01", "Sonia Secretária", None, perfil="secretaria")


def _setor_atual(banco: Banco) -> list[dict]:
    """A view `pendencias_setor_atual` da migration 250, lida na hora."""
    lotacao = {p["id"]: p.get("setor_id") for p in banco.tabelas["participantes"]}
    return [
        {
            "id_acao": p["id_acao"],
            "id_reuniao": p["id_reuniao"],
            "responsavel_id": p.get("responsavel_id"),
            "responsavel_setor_id": lotacao.get(p.get("responsavel_id")),
            "co_responsavel_id": p.get("co_responsavel_id"),
            "co_responsavel_setor_id": lotacao.get(p.get("co_responsavel_id")),
        }
        for p in banco.tabelas["pendencias"]
    ]


def _pendencia(id_acao: str, id_reuniao: str, responsavel_id: str, co_responsavel_id: str | None = None) -> dict:
    return {
        "id_acao": id_acao,
        "id_reuniao": id_reuniao,
        "descricao_acao": f"Ação {id_acao}",
        "responsavel_id": responsavel_id,
        "co_responsavel_id": co_responsavel_id,
        "status": "PENDENTE",
        "prazo": None,
        "deleted_at": None,
    }


def _banco(participantes: list[dict] | None = None, pendencias: list[dict] | None = None) -> Banco:
    return Banco(
        {
            "setores": [
                {"id": DIRETORIA, "responde_a_id": None, "visao_liberada": True, "ativo": True},
                {"id": GERENCIA, "responde_a_id": DIRETORIA, "visao_liberada": False, "ativo": True},
                {"id": UTI, "responde_a_id": GERENCIA, "visao_liberada": False, "ativo": True},
                {"id": OUTRA, "responde_a_id": None, "visao_liberada": False, "ativo": True},
                {"id": FARMACIA, "responde_a_id": OUTRA, "visao_liberada": False, "ativo": True},
            ],
            "setor_lideres": [{"setor_id": DIRETORIA, "participante_id": LARA["id"]}],
            "participantes": [dict(p) for p in (participantes or [LARA, ANA, BRUNO, MARIO, FABIO, ADMIN, SECRETARIA])],
            "reunioes": [
                {"id_reuniao": "R1", "facilitador_id": FABIO["id"], "status_ata": "FINALIZADA"},
                {"id_reuniao": "R2", "facilitador_id": None, "status_ata": "FINALIZADA"},
                {"id_reuniao": "N1", "facilitador_id": None, "status_ata": "FINALIZADA"},
            ],
            "pendencias": pendencias
            or [
                _pendencia("A001", "R1", ANA["id"]),
                _pendencia("A002", "R1", BRUNO["id"]),
                _pendencia("A003", "R2", BRUNO["id"], co_responsavel_id=ANA["id"]),
                _pendencia("A004", "N1", ANA["id"]),
            ],
        },
        vistas={"pendencias_setor_atual": _setor_atual},
    )


@pytest.fixture
def banco():
    return _banco()


@pytest.fixture
def como(monkeypatch):
    """Faz as rotas responderem como `pessoa`, com o recorte de verdade."""
    quem: dict = {}

    async def _participante(_user, _sb, fields=None):
        return dict(quem["pessoa"])

    async def _recorte(_user, sb):
        return dependencies.recorte_das_pendencias_de(sb, quem["pessoa"])

    monkeypatch.setattr(dependencies, "reunioes_do_nucleo", lambda _sb: ["N1"])
    monkeypatch.setattr(dependencies, "recursos_nsp_da_pessoa", lambda _sb, _me: set())
    for router in (comentarios_router, pendencias_router):
        monkeypatch.setattr(router, "get_participante_for_user", _participante)
        monkeypatch.setattr(router, "get_recorte_das_pendencias", _recorte)

    def _trocar(pessoa: dict) -> dict:
        quem["pessoa"] = pessoa
        return {"id": f"auth-{pessoa['id']}", "email": f"{pessoa['id']}@ex.com"}

    return _trocar


def _lista(banco: Banco, pessoa: dict) -> list[str]:
    recorte = dependencies.recorte_das_pendencias_de(banco, pessoa)
    linhas, _total = consultar_pendencias(banco, recorte=recorte, limit=50)
    return sorted(linha["id_acao"] for linha in linhas)


async def _detalhe(banco: Banco, user: dict, id_acao: str) -> int:
    try:
        await pendencias_router.get_pendencia(id_acao=id_acao, current_user=user, supabase=banco)
    except HTTPException as recusa:
        return recusa.status_code
    return 200


class TestLiderVeAEquipe:
    def test_lider_ve_na_lista_a_pendencia_da_equipe_dois_niveis_abaixo(self, banco, como):
        como(LARA)

        assert _lista(banco, LARA) == ["A001", "A003"]

    def test_a_lista_nao_devolve_o_setor_embutido(self, banco, como):
        como(LARA)
        linhas, _ = consultar_pendencias(banco, recorte=dependencies.recorte_das_pendencias_de(banco, LARA), limit=50)

        assert all(not any(chave.startswith("equipe_") for chave in linha) for linha in linhas)

    @pytest.mark.asyncio
    async def test_lider_abre_o_detalhe_da_pendencia_do_responsavel_e_do_co_responsavel(self, banco, como):
        user = como(LARA)

        assert await _detalhe(banco, user, "A001") == 200
        assert await _detalhe(banco, user, "A003") == 200

    @pytest.mark.asyncio
    async def test_quem_esta_fora_da_equipe_recebe_a_mesma_recusa_de_hoje(self, banco, como):
        user = como(LARA)

        assert await _detalhe(banco, user, "A002") == 404
        with pytest.raises(HTTPException) as chat:
            await comentarios_router.list_comentarios(
                id_acao="A002", limit=50, offset=0, current_user=user, supabase=banco
            )
        assert chat.value.status_code == 404
        with pytest.raises(HTTPException) as historico:
            await pendencias_router.historico_da_pendencia(id_acao="A002", current_user=user, supabase=banco)
        assert historico.value.status_code == 404

    @pytest.mark.asyncio
    async def test_o_lider_do_topo_nao_ve_a_pendencia_oculta_do_nucleo(self, banco, como):
        user = como(LARA)

        assert "A004" not in _lista(banco, LARA)
        assert await _detalhe(banco, user, "A004") == 403


class TestTrocaDeSetor:
    @pytest.mark.asyncio
    async def test_trocar_o_setor_do_responsavel_muda_na_hora_quem_ve(self, banco, como):
        user = como(LARA)
        lotacao = {p["id"]: p for p in banco.tabelas["participantes"]}

        lotacao[BRUNO["id"]]["setor_id"] = GERENCIA
        lotacao[ANA["id"]]["setor_id"] = FARMACIA

        # A002 é antiga e entrou; a A001 saiu com a Ana; a A003 continua pelo Bruno.
        assert _lista(banco, LARA) == ["A002", "A003"]
        assert await _detalhe(banco, user, "A002") == 200
        assert await _detalhe(banco, user, "A001") == 404


class TestMarcaDoHospitalInteiro:
    @pytest.mark.asyncio
    async def test_a_marca_ve_todas_menos_as_ocultas_do_nucleo(self, banco, como):
        user = como(MARIO)

        assert _lista(banco, MARIO) == ["A001", "A002", "A003"]
        assert await _detalhe(banco, user, "A001") == 200
        assert await _detalhe(banco, user, "A004") == 403


class TestLiderComenta:
    @pytest.mark.asyncio
    async def test_lider_le_e_cria_comentario_na_pendencia_da_equipe(self, banco, como):
        user = como(LARA)

        criado = await comentarios_router.create_comentario(
            id_acao="A001", req=ComentarioCreate(conteudo="Como está?"), current_user=user, supabase=banco
        )
        lidos = await comentarios_router.list_comentarios(
            id_acao="A001", limit=50, offset=0, current_user=user, supabase=banco
        )

        assert criado["autor_id"] == LARA["id"]
        assert [c["conteudo"] for c in lidos] == ["Como está?"]


class TestLiderNaoAge:
    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "comando",
        ["iniciar", "anotar", "concluir", "repactuar", "cancelar", "reabrir", "contestar", "ajustar", "recusar"],
    )
    async def test_cada_acao_recusa_o_lider_sem_vinculo(self, banco, como, comando):
        user = como(LARA)
        corpo = AcaoPendenciaRequest(comando=comando, anotacao="Pelo Líder", prazo=date(2099, 1, 1))

        with pytest.raises(HTTPException) as recusa:
            await pendencias_router.agir_na_pendencia(id_acao="A001", body=corpo, current_user=user, supabase=banco)

        assert recusa.value.status_code == 403

    @pytest.mark.asyncio
    async def test_a_conclusao_com_anexo_recusa_o_lider_sem_vinculo(self, banco, como):
        user = como(LARA)

        with pytest.raises(HTTPException) as recusa:
            await pendencias_router.concluir_a_pendencia(
                id_acao="A001", anotacao="Pelo Líder", arquivo=None, current_user=user, supabase=banco
            )

        assert recusa.value.status_code == 403


class _Espiao:
    """Anota tudo o que a consulta manda ao banco."""

    def __init__(self, banco: Banco):
        self._banco = banco
        self.enviado: list[str] = []

    def table(self, nome):
        return _ConsultaEspiada(self._banco.table(nome), self.enviado)


class _ConsultaEspiada:
    def __init__(self, consulta, enviado: list[str]):
        self._consulta = consulta
        self._enviado = enviado

    def __getattr__(self, nome):
        alvo = getattr(self._consulta, nome)
        if not callable(alvo):
            return _ConsultaEspiada(alvo, self._enviado)

        def _chamada(*args, **kwargs):
            self._enviado.append(repr((nome, args, kwargs)))
            resultado = alvo(*args, **kwargs)
            return _ConsultaEspiada(resultado, self._enviado) if hasattr(resultado, "execute") else resultado

        return _chamada


class TestFiltroPorSetor:
    def test_a_equipe_de_600_pessoas_vai_ao_banco_como_setores(self, como):
        equipe = [_pessoa(f"E{n:03d}", f"Pessoa {n}", UTI) for n in range(600)]
        banco = _banco(
            participantes=[LARA, BRUNO, *equipe],
            pendencias=[_pendencia("A900", "R2", "E599"), _pendencia("A901", "R2", BRUNO["id"])],
        )
        como(LARA)
        recorte = dependencies.recorte_das_pendencias_de(banco, LARA)
        espiao = _Espiao(banco)

        linhas, _ = consultar_pendencias(espiao, recorte=recorte, limit=50)

        assert [linha["id_acao"] for linha in linhas] == ["A900"]
        enviado = " ".join(espiao.enviado)
        assert UTI in enviado
        assert not any(pessoa["id"] in enviado for pessoa in equipe)


class TestMesmoRecorteNoPainelENoConector:
    def test_o_painel_conta_as_pendencias_da_equipe(self, banco, como):
        como(LARA)
        recorte = dependencies.recorte_das_pendencias_de(banco, LARA)

        painel = montar_painel(banco, recorte, hoje=date(2026, 12, 9), agora=datetime(2026, 12, 9, 12, tzinfo=UTC))

        assert painel.situacoes.pendente == 2

    def test_o_conector_responde_com_as_pendencias_da_equipe(self, banco, como):
        como(LARA)

        resposta = ferramenta_pendencias.executar({}, LARA, banco)

        assert sorted(p["id"] for p in resposta["pendencias"]) == ["A001", "A003"]


class TestQuemJaViaContinuaVendo:
    def test_responsavel_co_responsavel_facilitador_e_super_admin(self, banco, como):
        assert _lista(banco, ANA) == ["A001", "A003"]
        assert _lista(banco, BRUNO) == ["A002", "A003"]
        assert _lista(banco, FABIO) == ["A001", "A002"]
        assert _lista(banco, ADMIN) == ["A001", "A002", "A003"]

    @pytest.mark.asyncio
    async def test_a_secretaria_continua_recusada(self, banco, como):
        user = como(SECRETARIA)

        assert await _detalhe(banco, user, "A001") == 403
