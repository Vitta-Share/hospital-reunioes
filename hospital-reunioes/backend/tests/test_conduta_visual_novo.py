"""O kit de conhecimento do Canal de Conduta diz o Comitê no visual novo do
hospital (issue #2410, PRD #2342, ADR 0118). As telas têm teste no frontend
(`src/components/conduta/visualNovo.test.tsx`)."""

from pathlib import Path

KIT = Path(__file__).resolve().parents[1] / "app" / "conhecimento" / "canal-de-conduta.md"


def test_o_kit_do_canal_diz_o_comite_no_visual_novo_do_hospital():
    kit = KIT.read_text(encoding="utf-8")
    assert "No visual novo do hospital, ainda em conferência e desligado no endereço de uso" in kit
    assert "cada linha começa com o selo de situação" in kit
    assert "fica cinza quando o caso não tem prazo" in kit
    assert "no celular os filtros ficam atrás do botão Filtros" in kit
    assert "o avatar redondo com as iniciais" in kit
    assert "o botão bloqueado tem um desenho só" in kit
    assert "nenhuma tela do Comitê rola de lado no celular" in kit
