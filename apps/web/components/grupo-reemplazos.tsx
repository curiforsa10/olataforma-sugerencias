"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api-client";
import { formatoNumero } from "@/lib/formato";
import type { GrupoVentas } from "@/lib/types";
import { EMPRESAS, textoEmpresas } from "@/components/stock-empresa";

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** "202504" -> "Abr 25" */
function etiquetaMes(yyyymm: string): string {
  if (!yyyymm || yyyymm.length < 6) return yyyymm;
  const mes = parseInt(yyyymm.slice(4, 6), 10);
  return `${MESES[mes - 1] ?? yyyymm.slice(4, 6)} ${yyyymm.slice(2, 4)}`;
}

// El vigente primero y en el color fuerte: es el que hay que mirar. Los demas en
// grises que se van apagando, que es justo lo que les paso a sus ventas.
const COLORES = ["#1e40af", "#94a3b8", "#cbd5e1", "#e2e8f0", "#f1f5f9"];

/**
 * Las sucursales que tienen stock de algun codigo del grupo, la de mas stock primero.
 *
 * Una columna por sucursal en vez de solo el total (Abastecimiento, 13-11-2026), pero
 * solo las que tienen algo: con las ~14 sucursales siempre, la tabla seria casi toda
 * ceros. Vacio cuando la vista ya es de una sola sucursal (el vendedor) o la API es
 * anterior y no trae el desglose: ahi queda la columna de stock de siempre.
 */
export function sucursalesConStock(data: GrupoVentas): string[] {
  if (data.sucursal) return [];
  const total: Record<string, number> = {};
  for (const m of data.miembros) {
    for (const [s, c] of Object.entries(m.stock_por_sucursal ?? {})) {
      if (c > 0) total[s] = (total[s] ?? 0) + c;
    }
  }
  return Object.keys(total).sort((a, b) => total[b] - total[a] || a.localeCompare(b));
}

function CeldaStock({ valor, detalle }: { valor: number; detalle?: string }) {
  // El cero en gris claro: lo que importa es donde SI hay.
  return (
    <td
      className={`px-3 py-2 text-right tabular-nums ${valor ? "" : "text-slate-300"}`}
      title={detalle || undefined}
    >
      {valor ? formatoNumero(valor) : "—"}
    </td>
  );
}

/**
 * El historial del repuesto: que codigo reemplazo a cual, y cuanto vendio cada uno.
 *
 * Sin esto el comprador ve un numero consolidado y no sabe de donde viene. Un
 * repuesto que siempre se vendio igual parece nuevo cada vez que FORD lo renumera.
 *
 * No se muestra nada cuando el codigo no tiene reemplazos: una tabla de una sola
 * fila no dice nada.
 */
export function GrupoReemplazos({
  producto,
  consulta = false,
  sucursalId,
  alternativa,
}: {
  producto: string;
  /** Vista del vendedor: usa la ruta de consulta y enlaza a su propia ficha. */
  consulta?: boolean;
  /** Vista del vendedor: venta y stock de una sola sucursal (sin esto, de todas). */
  sucursalId?: string;
  /** Qué mostrar cuando el código NO tiene reemplazos (hoy la tarjeta desaparece). La vista del
   *  vendedor pone aquí la venta del código, para tener siempre un solo gráfico de ventas. */
  alternativa?: ReactNode;
}) {
  const [data, setData] = useState<GrupoVentas | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let activo = true;
    // Un fallo de antes no deja el historial oculto para siempre. Los datos viejos se quedan
    // mientras llegan los nuevos (la tabla dice de que sucursal son), para no saltar el diseño.
    setError(false);
    (consulta ? api.consultaGrupoVentas(producto, sucursalId) : api.grupoVentas(producto))
      .then((r) => activo && setData(r))
      .catch(() => activo && setError(true));
    return () => {
      activo = false;
    };
  }, [producto, consulta, sucursalId]);

  const filas = useMemo(() => {
    if (!data) return [];
    return data.meses.map((m) => {
      const fila: Record<string, string | number> = { mes: etiquetaMes(String(m.mes)) };
      for (const miembro of data.miembros) {
        fila[miembro.producto] = Number(m[miembro.producto] ?? 0);
      }
      return fila;
    });
  }, [data]);

  // Mientras carga no se muestra nada (ni la alternativa: parpadearía antes de saber si hay grupo).
  if (!data && !error) return null;
  if (error || !data || data.miembros.length < 2) return <>{alternativa ?? null}</>;

  const fuera = data.miembros.filter((m) => !m.cuenta_en_el_total);
  // Solo la vista del vendedor trae el transito por codigo: en las demas la columna no existe.
  const conTransito = data.miembros.some((m) => m.transito !== undefined);
  const sucursales = sucursalesConStock(data);
  // El total del grupo separado por empresa: una fila por empresa bajo el total
  // (Abastecimiento, 21-12-2026). Una API anterior no lo trae y no se muestra.
  const porEmpresa = data.total_stock_por_sucursal_empresa;
  const empresaEn = (s: string, e: string) => porEmpresa?.[s]?.[e] ?? 0;
  const totalEmpresa = (e: string) =>
    Object.values(porEmpresa ?? {}).reduce((a, d) => a + (d[e] ?? 0), 0);

  return (
    <Card>
      <CardHeader className="space-y-1">
        <CardTitle>Historial de reemplazos</CardTitle>
        <p className="text-[12px] text-slate-500">
          {consulta
            ? `Estos ${data.miembros.length} códigos sirven para lo mismo: aquí se suman su stock y su venta${
                data.sucursal ? ` (solo ${data.sucursal})` : ""
              }.`
            : `El sugerido trata estos ${data.miembros.length} códigos como una sola pieza: suma su stock y su venta, y compra con el vigente.`}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Código</th>
                <th className="px-3 py-2">Código FORD</th>
                <th className="px-3 py-2 text-right">Venta 12m</th>
                <th className="px-3 py-2 text-right">Venta total</th>
                <th className="px-3 py-2">Última venta</th>
                {sucursales.map((s) => (
                  <th key={s} className="whitespace-nowrap px-3 py-2 text-right">
                    {s}
                  </th>
                ))}
                <th className="px-3 py-2 text-right">
                  {sucursales.length > 0 ? "Stock total" : "Stock"}
                </th>
                {conTransito && <th className="px-3 py-2 text-right">En tránsito</th>}
              </tr>
            </thead>
            <tbody>
              {data.miembros.map((m) => (
                <tr
                  key={m.producto}
                  className={`border-t border-slate-100 ${
                    m.cuenta_en_el_total ? "" : "bg-amber-50/60"
                  }`}
                >
                  <td className="px-3 py-2">
                    <Link
                      href={`${consulta ? "/consulta-productos" : "/catalogo"}/${encodeURIComponent(m.producto)}`}
                      className="font-mono text-[12px] text-slate-700 hover:text-brand"
                    >
                      {m.producto}
                    </Link>
                    {m.es_vigente ? (
                      <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                        VIGENTE
                      </span>
                    ) : (
                      <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                        DADO DE BAJA
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                    {m.sku_ford ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatoNumero(m.venta_12m)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-500">
                    {formatoNumero(m.venta_total)}
                  </td>
                  <td className="px-3 py-2 text-slate-500">
                    {m.ultimo_mes_con_venta ? etiquetaMes(m.ultimo_mes_con_venta) : "—"}
                  </td>
                  {sucursales.map((s) => (
                    <CeldaStock
                      key={s}
                      valor={m.stock_por_sucursal?.[s] ?? 0}
                      detalle={textoEmpresas(m.stock_por_sucursal_empresa?.[s])}
                    />
                  ))}
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatoNumero(m.stock)}
                  </td>
                  {conTransito && (
                    <td
                      className={`px-3 py-2 text-right tabular-nums ${
                        (m.transito ?? 0) > 0 ? "font-medium text-sky-800" : "text-slate-500"
                      }`}
                    >
                      {formatoNumero(m.transito ?? 0)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                <td className="px-3 py-2" colSpan={2}>
                  Total del grupo
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatoNumero(data.total_venta_12m ?? 0)}
                </td>
                <td className="px-3 py-2" />
                <td className="px-3 py-2" />
                {sucursales.map((s) => (
                  <CeldaStock key={s} valor={data.total_stock_por_sucursal?.[s] ?? 0} />
                ))}
                <td className="px-3 py-2 text-right tabular-nums">
                  {formatoNumero(data.total_stock ?? 0)}
                </td>
                {conTransito && (
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatoNumero(
                      data.miembros
                        .filter((m) => m.cuenta_en_el_total)
                        .reduce((a, m) => a + (m.transito ?? 0), 0)
                    )}
                  </td>
                )}
              </tr>
              {porEmpresa &&
                EMPRESAS.map(([e, nombre]) => (
                  <tr key={e} className="border-t border-slate-100 text-[12.5px] text-slate-600">
                    <td className="px-3 py-1.5 pl-6" colSpan={2}>
                      {nombre}
                    </td>
                    <td className="px-3 py-1.5" colSpan={3} />
                    {sucursales.map((s) => (
                      <CeldaStock key={s} valor={empresaEn(s, e)} />
                    ))}
                    <td className="px-3 py-1.5 text-right tabular-nums">
                      {formatoNumero(totalEmpresa(e))}
                    </td>
                    {conTransito && <td className="px-3 py-1.5" />}
                  </tr>
                ))}
            </tfoot>
          </table>
        </div>

        {/* Un codigo que FORD declara reemplazo pero el motor no agrupo NO puede
            sumar al total, o el numero del pie no cuadraria con el sugerido. */}
        {fuera.length > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
            {fuera.map((m) => m.producto).join(", ")}{" "}
            {fuera.length === 1 ? "no está sumado" : "no están sumados"} en el total.
            {/* El motivo habla del sugerido de compras: al vendedor no le sirve. */}
            {!consulta && <> {fuera[0].motivo_fuera}</>}
          </p>
        )}

        {filas.length > 0 && (
          <div>
            <p className="mb-1 text-[12px] text-slate-500">
              Venta de los últimos 12 meses, por código. La altura total es la venta
              del repuesto; los colores muestran el traspaso de un código al otro.
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={filas} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="mes"
                  tick={{ fontSize: 11, fill: "#475569" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                  tickFormatter={(v: number) => formatoNumero(v)}
                />
                <Tooltip
                  cursor={{ fill: "#f1f5f9" }}
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e2e8f0" }}
                  formatter={(v: number, name: string) => [formatoNumero(v), name]}
                />
                <Legend iconType="square" wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                {data.miembros.map((m, i) => (
                  // Apiladas (mismo stackId) y no lado a lado: lo que importa es
                  // cuanto se vende del repuesto, y adentro se ve el traspaso.
                  <Bar
                    key={m.producto}
                    dataKey={m.producto}
                    name={m.producto}
                    stackId="grupo"
                    fill={COLORES[i % COLORES.length]}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
