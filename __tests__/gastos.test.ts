import { describe, expect, test } from "bun:test";
import { estadoGasto, faltaGasto, finDeMes, mesAnterior, mesSiguiente, progresoCuotas } from "../lib/gastos";

describe("estado de un gasto", () => {
  test("pendiente, parcial y pagado", () => {
    expect(estadoGasto({ monto: 500, monto_pagado: 0 })).toBe("pendiente");
    expect(estadoGasto({ monto: 500, monto_pagado: 300 })).toBe("parcial");
    expect(estadoGasto({ monto: 500, monto_pagado: 500 })).toBe("pagado");
  });

  test("lo que falta, sin errores de centavos", () => {
    expect(faltaGasto({ monto: 0.3, monto_pagado: 0.1 })).toBe(0.2);
    expect(faltaGasto({ monto: 10, monto_pagado: 10 })).toBe(0);
  });
});

describe("cuotas", () => {
  test("14 cuotas de $500: una pagada y otra parcial", () => {
    const p = progresoCuotas({ monto: 500, cuotas_total: 14 }, [
      { monto: 500, monto_pagado: 500 },
      { monto: 500, monto_pagado: 200 },
    ]);
    expect(p.pagadas).toBe(1);
    expect(p.restantes).toBe(13);
    expect(p.pagado).toBe(700);
    // 300 de la parcial + 12 cuotas sin generar
    expect(p.falta).toBe(300 + 12 * 500);
  });

  test("al inicio falta el total", () => {
    expect(progresoCuotas({ monto: 500, cuotas_total: 14 }, []).falta).toBe(7000);
  });
});

describe("meses", () => {
  test("anterior y siguiente cruzan el año", () => {
    expect(mesAnterior("2027-01")).toBe("2026-12");
    expect(mesSiguiente("2026-12")).toBe("2027-01");
  });

  test("fin de mes", () => {
    expect(finDeMes("2027-02")).toBe("2027-02-28");
    expect(finDeMes("2026-12")).toBe("2026-12-31");
  });
});
