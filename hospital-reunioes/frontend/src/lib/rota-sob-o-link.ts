/**
 * Se a rota atual cai sob um link do menu: a regra de "ativo" do menu lateral,
 * que a barra inferior do celular também segue (issue #2403). O Dashboard
 * acende só nele mesmo; os demais, nele e em tudo o que mora abaixo dele.
 */
export function rotaSobOLink(href: string, pathname: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}
