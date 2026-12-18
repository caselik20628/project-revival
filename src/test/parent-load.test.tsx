import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ call: vi.fn(), toast: vi.fn(), closeModal: vi.fn() }));
vi.mock("@/components/admin/core", () => ({
  useAdmin: () => ({ call: mocks.call, toast: mocks.toast, closeModal: mocks.closeModal }),
  Modal: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
import { ParentLoadBox } from "@/components/admin/parent-load";

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const products = [
  { name: "Drip Client", plans: 3, loaded: true, off: false },
  { name: "Drip Lite", plans: 1, loaded: false, off: false },
  { name: "Windows Key", plans: 2, loaded: false, off: false },
];
const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;

describe("Admin: load products from the parent shop", () => {
  it("ticks nothing by itself and loads only the chosen products", async () => {
    const done = vi.fn();
    mocks.call.mockImplementation(async (method: string) => (method === "GET" ? { products } : { created: 2, updated: 0, total: 2 }));
    render(<ParentLoadBox onDone={done} />);
    await waitFor(() => expect(screen.getByText("Drip Client")).toBeTruthy());
    expect(screen.getByText("0 of 3 selected")).toBeTruthy();
    expect(screen.getByText(/already in your shop/)).toBeTruthy();
    expect((screen.getByRole("button", { name: /LOAD/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(box("Windows Key"));
    fireEvent.click(screen.getByRole("button", { name: "LOAD 1 PRODUCT" }));
    await waitFor(() => expect(mocks.closeModal).toHaveBeenCalled());
    expect(mocks.call).toHaveBeenCalledWith("POST", "/sources/upstream/sync", { body: { names: ["Windows Key"] } });
    expect(mocks.toast).toHaveBeenCalledWith("1 product loaded · 2 new plans, 0 updated", "ok");
    expect(done).toHaveBeenCalled();
  });
  it("Select all takes the products the search shows", async () => {
    mocks.call.mockImplementation(async (method: string) => (method === "GET" ? { products } : { created: 0, updated: 4, total: 4 }));
    render(<ParentLoadBox onDone={() => {}} />);
    await waitFor(() => expect(screen.getByText("Drip Client")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("Search products to load"), { target: { value: "drip" } });
    fireEvent.click(box("Select all"));
    fireEvent.click(screen.getByRole("button", { name: "LOAD 2 PRODUCTS" }));
    await waitFor(() => expect(mocks.closeModal).toHaveBeenCalled());
    expect(mocks.call).toHaveBeenCalledWith("POST", "/sources/upstream/sync", { body: { names: ["Drip Client", "Drip Lite"] } });
  });
  it("shows which loaded products cost more now and selects them in one press", async () => {
    const list = [
      { name: "Alpha", plans: 2, loaded: true, off: false, up: 0, down: 0, changes: [] },
      { name: "Zeta", plans: 1, loaded: true, off: false, up: 1, down: 0, changes: [{ label: "7 Days", from: 120, to: 150 }] },
    ];
    mocks.call.mockImplementation(async (method: string) => (method === "GET" ? { products: list } : { created: 0, updated: 1, total: 1 }));
    render(<ParentLoadBox onDone={() => {}} />);
    await waitFor(() => expect(screen.getByText("Zeta")).toBeTruthy());
    expect(screen.getByText(/7 Days: cost \$1\.20 → \$1\.50/)).toBeTruthy();
    // The product that costs more is listed first.
    expect(screen.getAllByRole("checkbox").map((b) => b.getAttribute("aria-label"))).toEqual(["Select all", "Zeta", "Alpha"]);
    fireEvent.click(screen.getByRole("button", { name: "SELECT PRICE INCREASED (1)" }));
    expect(box("Zeta").checked).toBe(true);
    expect(box("Alpha").checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "LOAD 1 PRODUCT" }));
    await waitFor(() => expect(mocks.closeModal).toHaveBeenCalled());
    expect(mocks.call).toHaveBeenCalledWith("POST", "/sources/upstream/sync", { body: { names: ["Zeta"] } });
  });
  it("shows no price notice when the server sends no cost changes", async () => {
    mocks.call.mockImplementation(async () => ({ products }));
    render(<ParentLoadBox onDone={() => {}} />);
    await waitFor(() => expect(screen.getByText("Drip Client")).toBeTruthy());
    expect(screen.queryByTestId("price-risen")).toBeNull();
  });
});
