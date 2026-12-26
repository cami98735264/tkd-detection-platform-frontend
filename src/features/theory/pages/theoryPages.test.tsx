import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth/store/authStore";
import type { AuthUser } from "@/types/entities";

const h = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/http", () => ({ http: h }));

import { FeedbackProvider } from "@/feedback/FeedbackProvider";

import AttemptPage from "./AttemptPage";
import ChallengesPage from "./ChallengesPage";
import EvaluationEditorPage from "./EvaluationEditorPage";

const evaluation = {
  id: 1,
  title: "Teoría Blanco",
  description: "",
  belt_min: 1,
  belt_min_name: "Blanco",
  belt_max: 1,
  belt_max_name: "Blanco",
  difficulty: "basic",
  passing_score: 70,
  max_attempts: 3,
  xp_reward: 30,
  status: "published",
  question_count: 2,
  access: "current",
  attempts_used: 0,
  attempts_left: 3,
  best_score: null,
  passed: false,
  open_attempt: null,
};
const attempt = {
  id: 5,
  title: "Teoría Blanco",
  athlete_name: "Ana",
  number: 1,
  passing_score: 70,
  finished: false,
  questions: [
    {
      id: 10,
      type: "single",
      text: "¿Qué es el dobok?",
      image_url: null,
      options: [
        { id: "o1", text: "El uniforme" },
        { id: "o2", text: "El saludo" },
      ],
    },
    {
      id: 11,
      type: "multiple",
      text: "¿Cuáles son números?",
      image_url: null,
      options: [
        { id: "o1", text: "Hana" },
        { id: "o2", text: "Dul" },
        { id: "o3", text: "Dojang" },
      ],
    },
  ],
};

let responses: Record<string, unknown>;

function open(role: AuthUser["role"], path: string) {
  useAuthStore.setState({
    status: "ready",
    isAuthenticated: true,
    user: { id: 1, email: "a@x.co", full_name: "Ana", role } as AuthUser,
  });
  render(
    <MemoryRouter initialEntries={[path]}>
      <FeedbackProvider>
        <Routes>
          <Route path="/dashboard/retos" element={<ChallengesPage />} />
          <Route path="/dashboard/retos/intentos/:attemptId" element={<AttemptPage />} />
          <Route path="/dashboard/retos/evaluaciones/nueva" element={<EvaluationEditorPage />} />
          <Route
            path="/dashboard/retos/evaluaciones/:evaluationId"
            element={<EvaluationEditorPage />}
          />
        </Routes>
      </FeedbackProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  responses = {
    "/belts/": {
      results: [
        { id: 1, nombre: "Blanco", grado: 1 },
        { id: 2, nombre: "Amarillo", grado: 2 },
      ],
    },
  };
  h.get
    .mockReset()
    .mockImplementation((url: string) =>
      Promise.resolve(responses[url.split("?")[0]] ?? { count: 0, results: [] }),
    );
  h.post.mockReset().mockResolvedValue({});
  h.patch.mockReset().mockResolvedValue({});
  h.delete.mockReset().mockResolvedValue({});
});

describe("evaluations for athletes and guardians", () => {
  it("offers the athlete's level and locks higher ones", async () => {
    responses["/theory/evaluations/"] = {
      results: [
        evaluation,
        { ...evaluation, id: 2, title: "Teoría Negro", access: "locked", belt_min_name: "Negro" },
      ],
    };
    open("sportsman", "/dashboard/retos");
    expect(await screen.findByText("Teoría Blanco")).toBeInTheDocument();
    expect(screen.getByText("Se habilita en Negro.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Comenzar" })).toHaveLength(1);
  });

  it("tells an athlete without a belt to talk to the maestro", async () => {
    responses["/theory/evaluations/"] = {
      results: [],
      no_belt: true,
      detail: "Aún no tienes un cinturón asignado. Habla con tu maestro.",
    };
    open("sportsman", "/dashboard/retos");
    expect(await screen.findByText(/Habla con tu maestro/)).toBeInTheDocument();
  });

  it("does not let a guardian answer", async () => {
    responses["/parent/children/"] = [{ athlete_id: 3, athlete: { full_name: "Ana" } }];
    responses["/theory/evaluations/"] = { results: [evaluation] };
    const { useParentChildrenStore } =
      await import("@/features/athletes/store/parentChildrenStore");
    useParentChildrenStore.setState({
      children: [{ athlete_id: 3, athlete: { full_name: "Ana" } }] as never,
      fetchChildren: () => Promise.resolve(),
    } as never);
    open("parent", "/dashboard/retos");
    expect(await screen.findByText("Teoría Blanco")).toBeInTheDocument();
    expect(h.get.mock.calls.some(([u]) => String(u).includes("athlete_id=3"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Comenzar" })).not.toBeInTheDocument();
  });
});

describe("AttemptPage", () => {
  it("sends the answers and shows the graded result", async () => {
    responses["/theory/attempts/5/"] = attempt;
    open("sportsman", "/dashboard/retos/intentos/5");
    fireEvent.click(await screen.findByRole("radio", { name: "El saludo" }));
    fireEvent.click(screen.getByRole("radio", { name: "El uniforme" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Hana" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Dul" }));
    expect(screen.getByText("Respondiste 2 de 2.")).toBeInTheDocument();

    h.post.mockResolvedValue({
      ...attempt,
      finished: true,
      score: 50,
      passed: false,
      xp_awarded: 0,
      questions: [
        {
          ...attempt.questions[0],
          options: [
            { id: "o1", text: "El uniforme", is_correct: true },
            { id: "o2", text: "El saludo", is_correct: false },
          ],
          chosen: ["o1"],
          is_right: true,
          explanation: "Es la ropa de entrenamiento.",
          source: "Escuela: https://example.com/a",
        },
        { ...attempt.questions[1], chosen: ["o1", "o2"], is_right: false, explanation: "" },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Terminar evaluación" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getAllByRole("button").at(-1)!);
    await waitFor(() =>
      expect(h.post).toHaveBeenCalledWith("/theory/attempts/5/submit/", {
        answers: { "10": ["o1"], "11": ["o1", "o2"] },
      }),
    );
    expect(await screen.findByText("50 %")).toBeInTheDocument();
    expect(screen.getByText("Es la ropa de entrenamiento.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Escuela" })).toHaveAttribute(
      "href",
      "https://example.com/a",
    );
  });

  it("keeps unsent answers after a reload", async () => {
    responses["/theory/attempts/5/"] = attempt;
    sessionStorage.setItem("tkd.theory.attempt.5", JSON.stringify({ "10": ["o2"] }));
    open("sportsman", "/dashboard/retos/intentos/5");
    expect(await screen.findByRole("radio", { name: "El saludo" })).toBeChecked();
  });
});

describe("EvaluationEditorPage", () => {
  it("validates the questions, then creates and publishes", async () => {
    open("administrator", "/dashboard/retos/evaluaciones/nueva");
    await screen.findAllByRole("option", { name: "Blanco" });
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Prueba" } });
    fireEvent.change(screen.getByLabelText("Cinturón"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Agregar pregunta" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar" }));
    expect((await screen.findAllByText("Escribe la pregunta.")).length).toBeGreaterThan(0);
    expect(h.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Pregunta"), { target: { value: "¿Uno?" } });
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "true_false" } });
    h.post.mockResolvedValue({ id: 8, questions: [{ id: 80 }] });
    fireEvent.click(screen.getByRole("button", { name: "Guardar y publicar" }));
    await waitFor(() =>
      expect(h.post).toHaveBeenCalledWith("/theory/evaluations/8/status/", { status: "published" }),
    );
    const [url, body] = h.post.mock.calls[0];
    expect(url).toBe("/theory/evaluations/");
    expect(body).toMatchObject({
      title: "Prueba",
      belt_min: 1,
      belt_max: 1,
      passing_score: 70,
      max_attempts: 3,
      questions: [{ type: "true_false", text: "¿Uno?" }],
    });
  });
});
