import { formatoNumero } from "@/lib/formato";

/**
 * El stock separado por empresa (Abastecimiento, 21-12-2026): saber si está en
 * Curifor, Autopartes o Frontera. La API lo manda como {CURIFOR|AUTOPARTES|FRONTERA: stock}.
 */
export const EMPRESAS = [
  ["CURIFOR", "Curifor"],
  ["AUTOPARTES", "Autopartes"],
  ["FRONTERA", "Frontera"],
] as const;

/** "Curifor 10 · Autopartes 4": solo las empresas con stock. Vacío si no hay. */
export function textoEmpresas(porEmpresa?: Record<string, number> | null): string {
  return EMPRESAS.filter(([e]) => porEmpresa?.[e])
    .map(([e, nombre]) => `${nombre} ${formatoNumero(porEmpresa?.[e] ?? 0)}`)
    .join(" · ");
}

/** Una línea chica bajo un número de stock. No se muestra si la API no trae el dato. */
export function LineaEmpresas({ porEmpresa }: { porEmpresa?: Record<string, number> | null }) {
  if (!porEmpresa) return null;
  const texto = textoEmpresas(porEmpresa);
  return (
    <div className="-mt-1 pb-2 text-right text-[11.5px] text-slate-500" data-testid="stock-empresas">
      {texto || "Sin stock"}
    </div>
  );
}
