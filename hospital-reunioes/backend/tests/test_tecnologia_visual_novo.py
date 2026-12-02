"""O kit de conhecimento da Tecnologia diz a aba e a Central de Comando no
visual novo do hospital (issue #2414, PRD #2342, ADR 0118). As telas têm teste
no frontend (`src/components/tecnologia/visualNovo.test.tsx`)."""

from pathlib import Path

CONHECIMENTO = Path(__file__).resolve().parents[1] / "app" / "conhecimento"


def test_o_kit_da_tecnologia_diz_a_aba_no_visual_novo_do_hospital():
    kit = (CONHECIMENTO / "tecnologia.md").read_text(encoding="utf-8")
    assert "No visual novo do hospital, ainda em conferência e desligado no endereço de uso" in kit
    assert "cada linha começa com o selo de situação, todos da mesma largura" in kit
    assert "O selo fica cinza, porque o pedido não tem prazo" in kit
    assert "desde qual versão o pedido Em produção está no ar" in kit
    assert "a etiqueta Tem demonstração quando o pedido tem vídeo" in kit
    assert "com desde qual versão numa etiqueta ao lado" in kit
    assert "o Quadro continua em colunas" in kit
    assert "no celular os filtros ficam atrás do botão Filtros" in kit
    assert "nenhuma tela da Tecnologia rola de lado no celular" in kit


def test_o_kit_da_central_diz_a_central_no_visual_novo_do_hospital():
    kit = (CONHECIMENTO / "central-de-comando.md").read_text(encoding="utf-8")
    assert "No visual novo do hospital, ainda em conferência e desligado no endereço de uso" in kit
    assert "a tabela do convite ao Google vira cartões" in kit
    assert "nenhuma tela da Central rola de lado no celular" in kit
