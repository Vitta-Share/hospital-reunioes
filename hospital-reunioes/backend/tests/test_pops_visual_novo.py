"""O kit de conhecimento de POPs diz as telas no visual novo do hospital
(issue #2412, PRD #2342, ADR 0118). As telas têm teste no frontend
(`src/components/pops/visualNovo.test.tsx`)."""

from pathlib import Path

KIT = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "pops.md"


def test_o_kit_de_pops_diz_as_telas_no_visual_novo_do_hospital():
    kit = KIT.read_text(encoding="utf-8")
    assert "No visual novo do hospital, ainda em conferência e desligado no endereço de uso" in kit
    assert "cada linha começa com o selo de situação" in kit
    assert "O selo fica cinza, porque o módulo não dá prazo às etapas" in kit
    assert "Os grupos de cada setor na Biblioteca ficam neutros" in kit
    assert "no celular os filtros ficam atrás do botão Filtros" in kit
    assert "Nenhuma tela de POPs rola de lado no celular" in kit
