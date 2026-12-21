"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import { formatoNumero } from "@/lib/formato";
import type { StockSucursalRow } from "@/lib/types";
import { EMPRESAS } from "@/components/stock-empresa";

/**
 * Stock de un codigo por sucursal (varias bodegas de una sucursal se suman), solo las
 * que tienen stock, la de mas stock primero. Mismo criterio que la tabla del historial
 * de reemplazos, para que las dos se lean igual.
 */
export function stockPorSucursal(filas: StockSucursalRow[]): [string, number][] {
  const total: Record<string, number> = {};
  for (const f of filas) {
    if (!(f.stock > 0)) continue;
    const s = f.sucursal_id || "SIN SUCURSAL";
    total[s] = (total[s] ?? 0) + f.stock;
  }
  return Object.entries(total).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** {sucursal: {CURIFOR|AUTOPARTES|FRONTERA: stock}} con las mismas filas que `stockPorSucursal`. */
export function stockPorSucursalEmpresa(
  filas: StockSucursalRow[],
): Record<string, Record<string, number>> {
  const total: Record<string, Record<string, number>> = {};
  for (const f of filas) {
    if (!(f.stock > 0)) continue;
    const s = f.sucursal_id || "SIN SUCURSAL";
    const e = (f.origen ?? "").trim().toUpperCase() || "CURIFOR";
    const d = (total[s] ??= {});
    d[e] = (d[e] ?? 0) + f.stock;
  }
  return total;
}

/**
 * El stock del codigo en todas las sucursales, cuando el codigo NO tiene reemplazos.
 *
 * El historial de reemplazos ya muestra el stock por sucursal, pero desaparece si el
 * codigo esta solo, y en el detalle del sugerido el comprador se quedaba sin ver donde
 * hay stock del producto (Abastecimiento, 24-11-2026). Va en el mismo lugar y con el
 * mismo formato: una fila, una columna por sucursal con stock y el total al final.
 */
export function StockPorSucursalCodigo({ producto }: { producto: string }) {
  const [filas, setFilas] = useState<StockSucursalRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let activo = true;
    setError(false);
    setFilas(null);
    api
      .catalogoDetalle(producto)
      .then((d) => activo && setFilas(d.stock_por_sucursal ?? []))
      .catch(() => activo && setError(true));
    return () => {
      activo = false;
    };
  }, [producto]);

  // Si no se pudo leer, no se muestra nada: decir "sin stock" seria inventar.
  if (error || filas === null) return null;

  const sucursales = stockPorSucursal(filas);
  const total = sucursales.reduce((a, [, c]) => a + c, 0);
  // El mismo stock separado por empresa, una fila por empresa (Abastecimiento, 21-12-2026).
  const porEmpresa = stockPorSucursalEmpresa(filas);
  const totalEmpresa = (e: string) =>
    Object.values(porEmpresa).reduce((a, d) => a + (d[e] ?? 0), 0);

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle>Stock por sucursal</CardTitle>
        <p className="text-[12px] text-slate-500">
          Este código no tiene reemplazos: es su stock en todas las sucursales.
        </p>
      </CardHeader>
      <CardContent>
        {sucursales.length === 0 ? (
          <p className="text-sm text-slate-500">Este código no tiene stock en ninguna sucursal.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Código</th>
                  {sucursales.map(([s]) => (
                    <th key={s} className="whitespace-nowrap px-3 py-2 text-right">
                      {s}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right">Stock total</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono text-[12px] text-slate-700">{producto}</td>
                  {sucursales.map(([s, c]) => (
                    <td key={s} className="px-3 py-2 text-right tabular-nums">
                      {formatoNumero(c)}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">
                    {formatoNumero(total)}
                  </td>
                </tr>
                {EMPRESAS.map(([e, nombre]) => (
                  <tr key={e} className="border-t border-slate-100 text-[12.5px] text-slate-600">
                    <td className="px-3 py-1.5 pl-6">{nombre}</td>
                    {sucursales.map(([s]) => {
                      const v = porEmpresa[s]?.[e] ?? 0;
                      return (
                        <td
                          key={s}
                          className={`px-3 py-1.5 text-right tabular-nums ${v ? "" : "text-slate-300"}`}
                        >
                          {v ? formatoNumero(v) : "—"}
                        </td>
                      );
                    })}
                    <td className="px-3 py-1.5 text-right tabular-nums">{formatoNumero(totalEmpresa(e))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
