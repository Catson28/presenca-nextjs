import { describe, expect, it } from "vitest";
import { authErrorMessage } from "@/lib/auth-flow";
import { generateCode, hashCode, timingSafeEqual } from "@/lib/two-factor-crypto";

describe("2FA crypto", () => {
  it("gera sempre 6 dígitos", () => {
    for (let i = 0; i < 500; i++) expect(generateCode()).toMatch(/^[1-9]\d{5}$/);
  });
  it("rejeita valores aleatórios enviesados (rejection sampling)", () => {
    const seq = [0xffffffff, 0xfffffffe, 12345]; // os dois primeiros caem acima do limite
    let i = 0;
    const code = generateCode((b) => { b[0] = seq[i++] ?? 0; });
    expect(i).toBe(3);
    expect(code).toBe(String(100_000 + (12345 % 900_000)));
  });
  it("o hash depende de utilizador, sessão, finalidade, código e segredo", async () => {
    const base = await hashCode("k", "123456", "u1", "s1", "login");
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashCode("k", "123456", "u1", "s1", "login")).toBe(base);
    for (const args of [["k", "123457", "u1", "s1", "login"], ["k", "123456", "u2", "s1", "login"], ["k", "123456", "u1", "s2", "login"], ["k", "123456", "u1", "s1", "enable"], ["x", "123456", "u1", "s1", "login"]] as const) {
      const [k, code, u, s, purpose] = args;
      expect(await hashCode(k, code, u, s, purpose)).not.toBe(base);
    }
  });
  it("timingSafeEqual", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });
});

describe("authErrorMessage", () => {
  it("traduz os erros mais comuns", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" })).toBe("Email ou palavra-passe errados.");
    expect(authErrorMessage({ code: "EMAIL_NOT_VERIFIED", message: "Email not verified" })).toContain("Confirma primeiro");
    expect(authErrorMessage({ code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" })).toBe("Já existe uma conta com este email.");
    expect(authErrorMessage(new Error("???"))).toBe("Ocorreu um erro. Tenta novamente.");
  });
});
