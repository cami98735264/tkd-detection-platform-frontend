import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  listPromotions: vi.fn(),
  promotionYears: vi.fn(),
  review: vi.fn(),
}));
vi.mock("../api/promotionsApi", () => ({ promotionsApi: h }));

import { FeedbackProvider } from "@/feedback/FeedbackProvider";

import PromotionsPanel from "./PromotionsPanel";

const pending = {
  id: 9,
  athlete: 3,
  athlete_name: "Ana",
  from_belt: null,
  from_belt_name: null,
  to_belt: 2,
  to_belt_name: "Amarillo",
  promotion_date: "2024-05-10",
  promotion_year: 2024,
  exam: null,
  diploma_number: "DIP-2024-0001",
  diploma_authorized: false,
  has_file: true,
  file_url: "/x/",
  diploma_url: null,
  can_download_diploma: false,
  can_download_file: true,
  can_edit: true,
  is_historical: true,
  review_status: "pending",
  review_reason: "",
  notes: "",
};

beforeEach(() => {
  h.listPromotions.mockReset().mockResolvedValue({ count: 1, results: [pending] });
  h.promotionYears.mockReset().mockResolvedValue([2024]);
  h.review.mockReset().mockResolvedValue({});
});

const renderPanel = () =>
  render(
    <FeedbackProvider>
      <PromotionsPanel belts={[]} reloadKey={0} />
    </FeedbackProvider>,
  );

describe("PromotionsPanel review", () => {
  it("approves a pending diploma", async () => {
    renderPanel();
    fireEvent.click((await screen.findAllByRole("button", { name: "Aprobar" }))[0]);
    await waitFor(() => expect(h.review).toHaveBeenCalledWith(9, "approve", ""));
  });

  it("requires a reason to reject", async () => {
    renderPanel();
    fireEvent.click((await screen.findAllByRole("button", { name: "Rechazar" }))[0]);
    const reason = await screen.findByLabelText("Motivo del rechazo");
    const submit = screen.getAllByRole("button", { name: "Rechazar" }).at(-1)!;
    expect(submit).toBeDisabled();
    fireEvent.change(reason, { target: { value: "La foto no se lee" } });
    fireEvent.click(submit);
    await waitFor(() => expect(h.review).toHaveBeenCalledWith(9, "reject", "La foto no se lee"));
  });
});
