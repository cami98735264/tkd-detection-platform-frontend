import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth/store/authStore";
import type { AuthUser } from "@/types/entities";

const h = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("@/lib/http", () => ({ http: h }));

import { FeedbackProvider } from "@/feedback/FeedbackProvider";

import EventsPage from "./EventsPage";

const row = (athlete: number, name: string, extra = {}) => ({
  athlete,
  athlete_name: name,
  answer: null,
  answered_by_name: null,
  answered_at: null,
  can_answer: true,
  ...extra,
});
const event = {
  id: 7,
  title: "Festival de fin de año",
  description: "Exhibición",
  date: "2099-12-20",
  time: "09:00:00",
  status: "published",
  has_image: false,
  image_url: null,
  is_past: false,
  responses: [row(1, "Ana"), row(2, "Luis", { answer: "no" })],
  counts: null,
  updated_at: "2026-12-01T00:00:00Z",
};

function open(role: AuthUser["role"], results: unknown[]) {
  useAuthStore.setState({
    status: "ready",
    isAuthenticated: true,
    user: { id: 1, email: "a@x.co", full_name: "Usuario", role } as AuthUser,
  });
  h.get.mockResolvedValue({ count: results.length, results });
  render(
    <FeedbackProvider>
      <EventsPage />
    </FeedbackProvider>,
  );
}

beforeEach(() => {
  for (const fn of Object.values(h)) fn.mockReset().mockResolvedValue({});
});

describe("EventsPage", () => {
  it("lets a parent answer differently for each child", async () => {
    open("parent", [event]);
    const ana = await screen.findByRole("group", { name: "Asistencia de Ana" });
    const luis = screen.getByRole("group", { name: "Asistencia de Luis" });
    expect(within(luis).getByRole("button", { name: "No asistiré" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    h.post.mockResolvedValue({
      ...event,
      responses: [row(1, "Ana", { answer: "yes" }), row(2, "Luis", { answer: "no" })],
    });
    fireEvent.click(within(ana).getByRole("button", { name: "Asistiré" }));
    await waitFor(() =>
      expect(h.post).toHaveBeenCalledWith("/events/7/respond/", { athlete: 1, answer: "yes" }),
    );
    await waitFor(() =>
      expect(within(ana).getByRole("button", { name: "Asistiré" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(screen.queryByRole("button", { name: /Nuevo evento/ })).not.toBeInTheDocument();
  });

  it("shows a minor the guardian's answer without buttons", async () => {
    open("sportsman", [
      {
        ...event,
        responses: [row(1, "Ana", { can_answer: false, answer: "yes", answered_by_name: "Marta" })],
      },
    ]);
    expect(await screen.findByText(/Asistirá \(respondió Marta\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Asistiré" })).not.toBeInTheDocument();
  });

  it("saves a draft or publishes from the administrator form", async () => {
    open("administrator", []);
    fireEvent.click((await screen.findAllByRole("button", { name: /Nuevo evento/ }))[0]);
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Copa" } });
    fireEvent.change(screen.getByLabelText("Descripción"), { target: { value: "Interna" } });
    fireEvent.change(screen.getByLabelText("Fecha"), { target: { value: "2099-01-01" } });
    fireEvent.change(screen.getByLabelText("Hora"), { target: { value: "10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" }));
    await waitFor(() => expect(h.post).toHaveBeenCalled());
    const [url, body] = h.post.mock.calls[0];
    expect(url).toBe("/events/");
    expect((body as FormData).get("status")).toBe("draft");
  });

  it("rejects a file that is not an image before uploading", async () => {
    open("administrator", [{ ...event, counts: { yes: 1, no: 2, pending: 3 }, responses: [] }]);
    fireEvent.click(await screen.findByRole("button", { name: "Editar" }));
    fireEvent.change(screen.getByLabelText(/Imagen/), {
      target: { files: [new File(["x"], "a.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("La imagen debe ser JPG, PNG o WebP")).toBeInTheDocument();
    expect(h.patch).not.toHaveBeenCalled();
  });

  it("lists who attends, who does not and who has not answered", async () => {
    open("administrator", [{ ...event, counts: { yes: 1, no: 0, pending: 1 }, responses: [] }]);
    const button = await screen.findByRole("button", { name: "Ver lista" });
    h.get.mockResolvedValue({
      yes: [{ athlete: 1, athlete_name: "Ana", answered_by_name: "Marta", answered_at: null }],
      no: [],
      pending: [{ athlete: 2, athlete_name: "Luis", answered_by_name: null, answered_at: null }],
    });
    fireEvent.click(button);
    expect(await screen.findByText("Respondió Marta")).toBeInTheDocument();
    expect(screen.getByText("Sin responder (1)")).toBeInTheDocument();
  });
});
