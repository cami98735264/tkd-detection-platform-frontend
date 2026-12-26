import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/features/auth/store/authStore";
import type { AuthUser } from "@/types/entities";

const h = vi.hoisted(() => ({
  listPromotions: vi.fn(),
  promotionYears: vi.fn(),
  myPermissions: vi.fn(),
  belts: vi.fn(),
  downloadFile: vi.fn(),
}));

vi.mock("../api/promotionsApi", () => ({
  promotionsApi: {
    listPromotions: h.listPromotions,
    promotionYears: h.promotionYears,
    myPermissions: h.myPermissions,
    belts: h.belts,
    diplomaUrl: (p: { id: number; diploma_url: string | null }) =>
      p.diploma_url ?? `/api/v1/belt-promotions/${p.id}/diploma/`,
    scanUrl: (p: { id: number }) => `/api/v1/belt-promotions/${p.id}/file/`,
  },
}));
vi.mock("@/lib/download", () => ({ downloadFile: h.downloadFile }));

import { FeedbackProvider } from "@/feedback/FeedbackProvider";

import MyDiplomasPage from "./MyDiplomasPage";

const base = {
  athlete: 3,
  athlete_name: "Ana",
  from_belt: 1,
  from_belt_name: "Blanco",
  to_belt: 2,
  promotion_date: "2026-10-01",
  exam: null,
  has_file: false,
  file_url: null,
  can_edit: false,
  can_download_file: false,
  is_historical: false,
  promotion_year: 2026,
  review_status: "approved",
  review_reason: "",
  notes: "",
};

beforeEach(() => {
  useAuthStore.setState({
    status: "ready",
    isAuthenticated: true,
    user: { id: 1, email: "a@x.co", full_name: "Ana", role: "sportsman" } as AuthUser,
  });
  h.belts.mockResolvedValue([]);
  h.promotionYears.mockResolvedValue([2026, 2024]);
  h.downloadFile.mockReset().mockResolvedValue(undefined);
  h.listPromotions.mockResolvedValue({
    count: 2,
    next: null,
    previous: null,
    results: [
      {
        ...base,
        id: 1,
        to_belt_name: "Amarillo",
        diploma_number: "DIP-2026-0001",
        diploma_authorized: true,
        can_download_diploma: true,
        diploma_url: "/api/v1/belt-promotions/1/diploma/",
      },
      {
        ...base,
        id: 2,
        to_belt_name: "Verde",
        diploma_number: "DIP-2026-0002",
        diploma_authorized: false,
        can_download_diploma: false,
        diploma_url: null,
      },
    ],
  });
});

function renderPage() {
  return render(
    <FeedbackProvider>
      <MyDiplomasPage />
    </FeedbackProvider>,
  );
}

describe("MyDiplomasPage", () => {
  it("offers the download only for authorized diplomas", async () => {
    h.myPermissions.mockResolvedValue([
      {
        athlete: 3,
        athlete_name: "Ana",
        can_view: true,
        can_register: false,
        can_download_generated: true,
      },
    ]);
    renderPage();
    expect(await screen.findByText("Amarillo")).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: /Descargar diploma/ });
    expect(buttons).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Cargar diploma/ })).not.toBeInTheDocument();

    fireEvent.click(buttons[0]);
    expect(h.downloadFile).toHaveBeenCalledWith(
      "/api/v1/belt-promotions/1/diploma/",
      "DIP-2026-0001.pdf",
    );
  });

  it("filters by promotion year", async () => {
    h.myPermissions.mockResolvedValue([]);
    renderPage();
    await screen.findByRole("option", { name: "2024" });
    fireEvent.change(screen.getByLabelText("Año"), { target: { value: "2024" } });
    await waitFor(() =>
      expect(h.listPromotions).toHaveBeenLastCalledWith({
        athleteId: undefined,
        year: 2024,
        page: 1,
      }),
    );
  });

  it("shows why a past diploma was rejected and hides its file without permission", async () => {
    h.myPermissions.mockResolvedValue([
      {
        athlete: 3,
        athlete_name: "Ana",
        can_view: true,
        can_register: true,
        can_download_generated: false,
      },
    ]);
    h.listPromotions.mockResolvedValue({
      count: 1,
      results: [
        {
          ...base,
          id: 5,
          to_belt_name: "Azul",
          diploma_number: "DIP-2024-0001",
          promotion_date: "2024-05-10",
          promotion_year: 2024,
          is_historical: true,
          has_file: true,
          can_edit: true,
          review_status: "rejected",
          review_reason: "La foto no se lee",
          diploma_authorized: false,
          can_download_diploma: false,
          diploma_url: null,
        },
      ],
    });
    renderPage();
    expect(await screen.findByText("La foto no se lee")).toBeInTheDocument();
    expect(screen.getByText("Diploma anterior · 2024")).toBeInTheDocument();
    expect(screen.getByText(/10\/05\/2024/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Descargar/ })).not.toBeInTheDocument();
    expect(screen.getByText(/requiere autorización del maestro/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reemplazar archivo/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cargar diploma anterior/ })).toBeInTheDocument();
  });

  it("explains what to do without any permission", async () => {
    h.myPermissions.mockResolvedValue([]);
    h.listPromotions.mockResolvedValue({ count: 0, results: [] });
    renderPage();
    expect(await screen.findByText(/necesitas la autorización del maestro/)).toBeInTheDocument();
  });
});
