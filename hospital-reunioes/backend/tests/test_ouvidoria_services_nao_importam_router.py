"""Os módulos de domínio e os jobs não importam do router.

O prazo, a guarda do caso apagado, a recusa de anexo, o fuso e os perfis saíram
de `routers/ouvidoria.py` para o Motor de prazos, a Retenção, o módulo de
anexos e o papel. Antes disso a Tela do responsável e o cron importavam do
router, e a dependência corria ao contrário: quem quisesse mudar o prazo
precisava abrir o arquivo das rotas. O teste lê os imports de verdade (AST),
não o texto, para que um docstring que cita o router não conte.

Desde a issue #2501 a regra vale para todo `app/services` e `app/cron`: a
leitura da Manifestação saiu do router para `ouvidoria_leitura`, e a Central de
Comando lê o caso dela."""

import ast
from pathlib import Path

APP = Path(__file__).resolve().parent.parent / "app"


def _modulos_importados(arquivo: Path) -> set[str]:
    nomes: set[str] = set()
    for no in ast.walk(ast.parse(arquivo.read_text(encoding="utf-8"))):
        if isinstance(no, ast.ImportFrom) and no.module:
            nomes.add(no.module)
            nomes.update(f"{no.module}.{alias.name}" for alias in no.names)
        elif isinstance(no, ast.Import):
            nomes.update(alias.name for alias in no.names)
    return nomes


def _arquivos_vigiados() -> list[Path]:
    return sorted(APP.glob("services/**/*.py")) + sorted(APP.glob("cron/**/*.py"))


def test_a_lista_vigiada_cobre_todo_services_e_cron():
    """Desde a issue #2501 o teste vale para todo `app/services` e `app/cron`,
    subpastas incluídas: a Central de Comando lia o caso da Ouvidoria pelo
    router, e a lista antiga (só `services/ouvidoria_*`) não a via."""
    arquivos = {str(arquivo.relative_to(APP)) for arquivo in _arquivos_vigiados()}
    assert {
        "services/ouvidoria_tela_do_responsavel.py",
        "services/ouvidoria_leitura.py",
        "services/central_de_comando/ferramenta_ouvidoria_dossie.py",
        "services/central_de_comando/ferramenta_ouvidoria_prazo.py",
        "services/seguranca_do_paciente/ao_confirmar.py",
        "cron/scheduler.py",
    } <= arquivos


def test_services_e_cron_nao_importam_de_routers():
    infratores = {
        str(arquivo.relative_to(APP)): sorted(
            nome for nome in _modulos_importados(arquivo) if nome.startswith("app.routers")
        )
        for arquivo in _arquivos_vigiados()
    }
    assert {arquivo: nomes for arquivo, nomes in infratores.items() if nomes} == {}
