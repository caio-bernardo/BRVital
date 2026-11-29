// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { PatientApp } from "./PatientApp";
import { Linking } from "react-native";

// Usa o renderizador web real também quando o teste é descoberto pela configuração da raiz.
vi.mock("react-native", () => vi.importActual("react-native-web"));
// O gerador nativo de aleatoriedade é substituído pela fronteira Web Crypto do ambiente de teste.
vi.mock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }));
// Metro registra PNGs como assets; o renderizador web de testes usa uma URI local.
vi.mock("../../logo-brvital.png", () => ({ default: { uri: "/logo-brvital.png" } }));
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const profile = { fullName: "Marina Duarte" };
const triageConsent = [{ purpose: "triage", granted: true, policyVersion: "2026-11" }];
const network = [
  { facilityId: "santa-casa", name: "Santa Casa de Misericórdia de São Paulo", address: "R. Dr. Cesário Mota Júnior, 112, Vila Buarque", specialties: ["clinica-geral", "cardiologia"], latitude: -23.5432, longitude: -46.6499 },
  { facilityId: "hu", name: "Hospital Universitário da USP", address: "Av. Prof. Lineu Prestes, 2565, Butantã", specialties: ["clinica-geral", "ortopedia"], latitude: -23.5649, longitude: -46.741 },
];
const recommendation = { ...network[0]!, distanceKm: 1.9, travelMinutes: null, waitMinutes: null, statusUpdatedAt: null };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Conta já aberta neste aparelho; `routes` responde às demais chamadas, na ordem. */
function mockApi(
  routes: [string | RegExp, (init?: RequestInit) => unknown][],
  account: { profile?: unknown; consents?: unknown; ticket?: unknown } = {},
) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    for (const [pattern, reply] of routes) {
      if (typeof pattern === "string" ? url.endsWith(pattern) : pattern.test(url)) {
        const body = reply(init);
        return body instanceof Response ? body : json(body);
      }
    }
    if (url.endsWith("/auth/guest")) return json({ accessToken: "guest-token", patientId: "patient-1" });
    if (url.endsWith("/facilities")) return json(network);
    if (url.endsWith("/profile")) return json("profile" in account ? account.profile : profile);
    if (url.endsWith("/consents")) return json(account.consents ?? triageConsent);
    if (url.endsWith("/tickets/active")) return json(account.ticket ?? null);
    throw new Error(`Chamada não prevista: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** O botão existe desde o primeiro quadro, mas só responde depois que a conta carrega. */
async function startTriage() {
  const start = await screen.findByRole("button", { name: "Triagem rápida" });
  await waitFor(() => expect(start.getAttribute("aria-disabled")).not.toBe("true"));
  fireEvent.click(start);
}

test("abre como convidado, sem pedir celular, direto na home com os hospitais da rede", async () => {
  const fetchMock = mockApi([], { profile: null, consents: [] });
  render(<PatientApp />);
  expect(await screen.findByRole("button", { name: "Triagem rápida" })).toBeTruthy();
  expect(screen.getByRole("img", { name: "BR Vital" })).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/auth/guest"), expect.objectContaining({ method: "POST" }));
  expect(sessionStorage.getItem("brvital.accessToken")).toBe("guest-token");
  expect(screen.queryByLabelText(/Celular/)).toBeNull();
  expect(screen.queryByText(/192/)).toBeNull();
  expect(await screen.findByText("Santa Casa de Misericórdia de São Paulo")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Buscar hospital por nome ou bairro"), { target: { value: "butanta" } });
  expect(screen.getByText("Hospital Universitário da USP")).toBeTruthy();
  expect(screen.queryByText("Santa Casa de Misericórdia de São Paulo")).toBeNull();
});

test("credencial recusada pela API vira nova conta de convidado em vez de travar", async () => {
  sessionStorage.setItem("brvital.accessToken", "expirada");
  let guest = false;
  const fetchMock = mockApi([
    ["/auth/guest", () => { guest = true; return { accessToken: "guest-token", patientId: "patient-2" }; }],
    ["/profile", () => (guest ? json(null) : json({ message: "Sessão inválida ou expirada. Entre novamente." }, 401))],
  ]);
  render(<PatientApp />);
  expect(await screen.findByRole("button", { name: "Triagem rápida" })).toBeTruthy();
  expect(sessionStorage.getItem("brvital.accessToken")).toBe("guest-token");
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/auth/guest"), expect.anything());
  expect(screen.queryByRole("alert")).toBeNull();
});

test("primeira triagem pede só o nome e a autorização numa tela só e segue para as perguntas", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  const fetchMock = mockApi(
    [
      ["/profile", (init) => (init?.method === "PUT" ? JSON.parse(String(init.body)) : null)],
      ["/consents", (init) => (init?.method === "POST" ? triageConsent : [])],
      ["/triage-sessions", () => ({ sessionId: "session-1", status: "in_progress", answers: {}, progress: { answered: 0, total: 4 }, nextQuestion: { id: "pain", text: "Você está com dor?", critical: false, options: [{ value: "nao", label: "Não" }, { value: "muita", label: "Sim, muita" }] } })],
    ],
  );
  render(<PatientApp />);
  await startTriage();
  fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Marina Duarte" } });
  expect(screen.queryByLabelText(/CPF/)).toBeNull();
  expect(screen.queryByLabelText(/Nascimento/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Começar triagem" }));
  expect(await screen.findByText(/Autorize o uso das respostas/)).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/triage-sessions"), expect.anything());
  fireEvent.click(screen.getByLabelText("Autorizar uso das respostas na pré-triagem"));
  fireEvent.click(screen.getByRole("button", { name: "Começar triagem" }));
  expect(await screen.findByText("Você está com dor?")).toBeTruthy();
  expect(screen.getByText("1 de 4")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Sim, muita" })).toBeTruthy();
  expect(sessionStorage.getItem("brvital.sessionId")).toBe("session-1");
});

test("sinal de alerta leva ao resultado de urgência máxima com hospital e senha, sem tela de bloqueio", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  sessionStorage.setItem("brvital.sessionId", "session-alert");
  const fetchMock = mockApi([
    ["/report", () => ({ id: "report-alert", sessionId: "session-alert", urgencyLevel: 1, specialties: ["clinica-geral", "cardiologia"], redFlags: ["dor_peito_irradiada"], explanation: ["Dor no peito que se espalha ou vem com suor frio é sinal de alerta."], rulesetVersion: "adulto-geral-0.3.0", contentHash: "hash", createdAt: "2026-11-11T12:00:00Z", synthetic: true })],
    [/\/recommendations\?/, () => [recommendation]],
    ["/consents", (init) => (init?.method === "POST" ? [...triageConsent, { purpose: "share_with_facility", granted: true, policyVersion: "2026-11" }] : triageConsent)],
    ["/tickets", () => ({ id: "ticket-alert", reportId: "report-alert", facilityId: "santa-casa", status: "requested", displayCode: null, externalRef: null, validUntil: null, failureReason: null, cancellationPending: false, queuePosition: null })],
    ["/tickets/ticket-alert", () => ({ id: "ticket-alert", reportId: "report-alert", facilityId: "santa-casa", status: "requested", displayCode: null, externalRef: null, validUntil: null, failureReason: null, cancellationPending: false, queuePosition: null })],
    ["/triage-sessions/session-alert", () => ({ sessionId: "session-alert", status: "completed", outcome: "REPORT_READY", nextQuestion: null, answers: { alerta_peito: "sim" }, progress: { answered: 5, total: 6 } })],
  ]);
  const openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  render(<PatientApp />);
  fireEvent.click(await screen.findByRole("button", { name: /Continuar triagem/ }));
  expect(await screen.findByText("Emergência")).toBeTruthy();
  expect(screen.getByText(/Vá agora ao hospital/)).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "ligue 192" }));
  expect(openURL).toHaveBeenCalledWith("tel:192");
  fireEvent.change(screen.getByLabelText("Ou informe bairro ou CEP de São Paulo"), { target: { value: "Centro" } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar hospitais" }));
  fireEvent.click(await screen.findByRole("button", { name: "Escolher Santa Casa de Misericórdia de São Paulo" }));
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/recommendations?area=Centro"), expect.anything());
  const issue = screen.getByRole("button", { name: "Pedir senha" });
  expect(issue.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(screen.getByLabelText("Autorizar envio dos dados ao hospital escolhido"));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Pedir senha" }));
  });
  expect(await screen.findByText("Pendente")).toBeTruthy();
  expect(screen.getByText(/O hospital ainda não confirmou a senha/)).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringMatching(/\/tickets$/),
    expect.objectContaining({ method: "POST", body: JSON.stringify({ reportId: "report-alert", facilityId: "santa-casa" }) }),
  );
});

test("permite começar nova triagem sem ficar preso ao resultado anterior", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  sessionStorage.setItem("brvital.sessionId", "old-session");
  mockApi([
    ["/triage-sessions", () => ({ sessionId: "new-session", status: "in_progress", nextQuestion: { id: "complaint", text: "Qual é o principal motivo da sua procura?", critical: false, options: [{ value: "febre", label: "Febre" }, { value: "trauma", label: "Queda ou ferimento" }] }, answers: {}, progress: { answered: 0, total: 4 } })],
  ]);
  render(<PatientApp />);
  fireEvent.click(await screen.findByRole("button", { name: "Começar uma nova triagem" }));
  expect(await screen.findByText("Qual é o principal motivo da sua procura?")).toBeTruthy();
  expect(sessionStorage.getItem("brvital.sessionId")).toBe("new-session");
});

test("pergunta de múltipla escolha envia todas as marcadas e trata Nenhuma como exclusiva", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  const sent: unknown[] = [];
  mockApi([
    ["/answers", (init) => { sent.push(JSON.parse(String(init?.body))); return { sessionId: "s", status: "in_progress", answers: {}, progress: { answered: 2, total: 4 }, nextQuestion: { id: "pain", text: "Você está com dor?", critical: false, options: [{ value: "nao", label: "Não" }, { value: "muita", label: "Sim, muita" }] } }; }],
    ["/triage-sessions", () => ({ sessionId: "s", status: "in_progress", answers: {}, progress: { answered: 1, total: 4 }, nextQuestion: { id: "comorbidities", text: "Você tem alguma destas condições de saúde?", critical: false, multiple: true, options: [{ value: "nenhuma", label: "Nenhuma" }, { value: "hipertensao", label: "Pressão alta" }, { value: "diabetes", label: "Diabetes" }] } })],
  ]);
  render(<PatientApp />);
  await startTriage();
  fireEvent.click(await screen.findByRole("checkbox", { name: "Nenhuma" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Pressão alta" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Diabetes" }));
  expect(screen.getByRole("checkbox", { name: "Nenhuma" }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  expect(await screen.findByText("Você está com dor?")).toBeTruthy();
  expect(sent).toEqual([{ questionId: "comorbidities", value: ["hipertensao", "diabetes"] }]);
});

test("senha pendente consulta confirmação no primeiro segundo sem antecipar aceite", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  const pending = { id: "ticket-1", reportId: "report-1", facilityId: "santa-casa", status: "sent", displayCode: null, externalRef: null, validUntil: null, failureReason: null, cancellationPending: false, queuePosition: null };
  mockApi([["/tickets/ticket-1", () => ({ ...pending, status: "active", displayCode: "KTR482", queuePosition: 13 })]], { ticket: pending });
  render(<PatientApp />);
  const open = await screen.findByRole("button", { name: /Ver minha senha/ });
  vi.useFakeTimers();
  await act(async () => {
    fireEvent.click(open);
  });
  expect(screen.getByText(/O hospital ainda não confirmou a senha/)).toBeTruthy();
  expect(screen.queryByText("KTR482")).toBeNull();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(screen.getByText("KTR482")).toBeTruthy();
  expect(screen.getByLabelText("13º na fila")).toBeTruthy();
  expect(screen.getByText("Senha confirmada pelo hospital")).toBeTruthy();
});

const activeTicket = { id: "ticket-visit", reportId: "report-visit", facilityId: "santa-casa", status: "active", displayCode: "KTR482", externalRef: "Encounter/123", validUntil: null, failureReason: null, cancellationPending: false, queuePosition: 2 };
function mockHospitalVisit(options: { failAttendance?: boolean; cancellationPending?: boolean } = {}) {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  const ticket = { ...activeTicket, cancellationPending: options.cancellationPending ?? false };
  return mockApi(
    [
      ["/simulate-attendance", () => (options.failAttendance ? json({ message: "O hospital não confirmou a conclusão." }, 503) : { ...ticket, status: "attended", queuePosition: null })],
      ["/cancel", () => ({ ...ticket, cancellationPending: true })],
      ["/tickets/ticket-visit", () => ticket],
    ],
    { ticket },
  );
}
async function openTicket() {
  const open = await screen.findByRole("button", { name: /Ver minha senha/ });
  await act(async () => {
    fireEvent.click(open);
  });
}

test("cancelamento pendente não é apresentado como senha cancelada", async () => {
  mockHospitalVisit();
  render(<PatientApp />);
  await openTicket();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar senha" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelamento" }));
  expect(await screen.findByText(/Cancelamento solicitado, aguardando confirmação do hospital/)).toBeTruthy();
  expect(screen.queryByText("Senha cancelada")).toBeNull();
});

test("conclui atendimento apenas após confirmação do hospital e permite uma nova triagem", async () => {
  const fetchMock = mockHospitalVisit();
  render(<PatientApp />);
  await openTicket();
  fireEvent.click(await screen.findByRole("button", { name: "Marcar como atendido" }));
  expect(await screen.findByText("Atendimento concluído. Cuide-se.")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining("/tickets/ticket-visit/simulate-attendance"),
    expect.objectContaining({ method: "POST" }),
  );
  expect(screen.queryByRole("button", { name: "Cancelar senha" })).toBeNull();
  expect(screen.getByRole("button", { name: "Fazer nova triagem" })).toBeTruthy();
});

test("falha do hospital mantém a senha ativa para tentar novamente", async () => {
  mockHospitalVisit({ failAttendance: true });
  render(<PatientApp />);
  await openTicket();
  fireEvent.click(await screen.findByRole("button", { name: "Marcar como atendido" }));
  expect(await screen.findByText(/O hospital não confirmou a conclusão/)).toBeTruthy();
  expect(screen.queryByText("Atendimento concluído. Cuide-se.")).toBeNull();
  expect(screen.getByRole("button", { name: "Marcar como atendido" })).toBeTruthy();
});

test("cancelamento pendente impede marcar como atendido", async () => {
  mockHospitalVisit({ cancellationPending: true });
  render(<PatientApp />);
  await openTicket();
  expect(await screen.findByText(/Cancelamento solicitado, aguardando confirmação/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Marcar como atendido" })).toBeNull();
});

test("mostra o hospital da senha no mapa sem inventar tempo e abre o Google Maps sem chave", async () => {
  const fetchMock = mockHospitalVisit();
  const openURL = vi.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  render(<PatientApp />);
  await openTicket();
  expect(screen.getByText("Caminho até o hospital")).toBeTruthy();
  expect(screen.getByText("R. Dr. Cesário Mota Júnior, 112, Vila Buarque")).toBeTruthy();
  expect(screen.getByLabelText("2º na fila")).toBeTruthy();
  expect(screen.queryByText(/min de carro/)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/recommendations"), expect.anything());
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Abrir rota no Google Maps" }));
  });
  expect(openURL).toHaveBeenCalledWith("https://www.google.com/maps/dir/?api=1&destination=-23.5432%2C-46.6499&travelmode=driving&dir_action=navigate");
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(screen.getByRole("button", { name: /Ver minha senha/ })).toBeTruthy();
});

test("corrigir uma resposta usa a próxima pergunta recalculada pela API", async () => {
  sessionStorage.setItem("brvital.accessToken", "patient-token");
  const complaint = { id: "complaint", text: "Qual é o principal motivo da sua procura?", critical: false, options: [{ value: "dor_peito", label: "Dor no peito" }, { value: "febre", label: "Febre" }] };
  const reply = (init?: RequestInit) => {
    const answer = init?.body ? (JSON.parse(String(init.body)) as { value: string }) : null;
    const nextQuestion = !answer
      ? complaint
      : answer.value === "dor_peito"
        ? { id: "peito_recente", text: "A dor no peito começou nas últimas 12 horas?", critical: true, options: [{ value: "sim", label: "Sim" }] }
        : { id: "febre_alta", text: "A temperatura passou de 39 °C?", critical: true, options: [{ value: "sim", label: "Sim" }] };
    return { sessionId: "session-edit", status: "in_progress", answers: answer ? { complaint: answer.value } : {}, nextQuestion, progress: { answered: answer ? 1 : 0, total: 5 } };
  };
  mockApi([["/answers", reply], ["/triage-sessions", reply]]);
  render(<PatientApp />);
  await startTriage();
  fireEvent.click(await screen.findByRole("button", { name: "Dor no peito" }));
  expect(await screen.findByText("A dor no peito começou nas últimas 12 horas?")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Voltar à pergunta anterior" }));
  fireEvent.click(screen.getByRole("button", { name: "Febre" }));
  expect(await screen.findByText("A temperatura passou de 39 °C?")).toBeTruthy();
  expect(screen.queryByText("A dor no peito começou nas últimas 12 horas?")).toBeNull();
});
