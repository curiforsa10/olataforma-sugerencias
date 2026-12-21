/**
 * La ficha separa el stock por empresa: Curifor, Autopartes o Frontera
 * (Abastecimiento, 21-12-2026). En la tabla de reemplazos y en la tarjeta de Stock.
 */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GrupoReemplazos } from "@/components/grupo-reemplazos";
import { LineaEmpresas, textoEmpresas } from "@/components/stock-empresa";

const mocks = vi.hoisted(() => ({ grupoVentas: vi.fn(), consultaGrupoVentas: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ api: mocks }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const miembro = (producto: string, es_vigente: boolean, stock_por_sucursal: Record<string, number>,
                 stock_por_sucursal_empresa?: Record<string, Record<string, number>>) => ({
  producto, es_vigente, sku_ford: null, venta_12m: 0, venta_total: 0, ultimo_mes_con_venta: null,
  stock: Object.values(stock_por_sucursal).reduce((a, b) => a + b, 0), stock_por_sucursal,
  stock_por_sucursal_empresa, cuenta_en_el_total: true, motivo_fuera: null,
});

describe("Historial de reemplazos", () => {
  it("bajo el total del grupo, una fila por empresa", async () => {
    mocks.grupoVentas.mockResolvedValue({
      producto: "25 DG9Z8100A", vigente: "25 DG9Z8100A", sucursal: null, meses: [],
      miembros: [
        miembro("25 DG9Z8100A", true, { TALCA: 14, "CD REPUESTOS": 6 },
                { TALCA: { CURIFOR: 10, AUTOPARTES: 4 }, "CD REPUESTOS": { CURIFOR: 6 } }),
        miembro("15 BE8Z8100A", false, { "CHILLAN VIEJO": 1 }, { "CHILLAN VIEJO": { FRONTERA: 1 } }),
      ],
      total_venta_12m: 0, total_stock: 21,
      total_stock_por_sucursal: { TALCA: 14, "CD REPUESTOS": 6, "CHILLAN VIEJO": 1 },
      total_stock_por_sucursal_empresa: {
        TALCA: { CURIFOR: 10, AUTOPARTES: 4 }, "CD REPUESTOS": { CURIFOR: 6 },
        "CHILLAN VIEJO": { FRONTERA: 1 },
      },
    });
    render(<GrupoReemplazos producto="25 DG9Z8100A" />);

    const tabla = await screen.findByRole("table");
    const filas = within(tabla).getAllByRole("row").map((f) =>
      within(f).queryAllByRole("cell").map((c) => c.textContent));
    // Columnas: código, FORD, venta 12m, venta total, última venta, TALCA, CD, CHILLAN VIEJO, total.
    expect(filas.slice(-4)).toEqual([
      ["Total del grupo", "0", "", "", "14", "6", "1", "21"],
      ["Curifor", "", "10", "6", "—", "16"],
      ["Autopartes", "", "4", "—", "—", "4"],
      ["Frontera", "", "—", "—", "1", "1"],
    ]);
    // Al pasar el mouse por el stock de un código en una sucursal.
    expect(within(tabla).getByTitle("Curifor 10 · Autopartes 4")).toHaveTextContent("14");
  });

  it("una API anterior, sin el dato, no agrega filas", async () => {
    mocks.grupoVentas.mockResolvedValue({
      producto: "A", vigente: "A", sucursal: null, meses: [],
      miembros: [miembro("A", true, { TALCA: 1 }), miembro("B", false, {})],
      total_venta_12m: 0, total_stock: 1, total_stock_por_sucursal: { TALCA: 1 },
    });
    render(<GrupoReemplazos producto="A" />);
    const tabla = await screen.findByRole("table");
    expect(within(tabla).queryByText("Autopartes")).not.toBeInTheDocument();
  });
});

describe("Tarjeta de Stock", () => {
  it("dice de qué empresa es el stock, solo las que tienen", () => {
    expect(textoEmpresas({ CURIFOR: 2, AUTOPARTES: 0, FRONTERA: 3 })).toBe("Curifor 2 · Frontera 3");
    render(<LineaEmpresas porEmpresa={{ AUTOPARTES: 4 }} />);
    expect(screen.getByTestId("stock-empresas")).toHaveTextContent("Autopartes 4");
  });

  it("sin stock lo dice, y sin el dato (API anterior) no muestra nada", () => {
    const { rerender } = render(<LineaEmpresas porEmpresa={{}} />);
    expect(screen.getByTestId("stock-empresas")).toHaveTextContent("Sin stock");
    rerender(<LineaEmpresas porEmpresa={undefined} />);
    expect(screen.queryByTestId("stock-empresas")).not.toBeInTheDocument();
  });
});
