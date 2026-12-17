import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import { StudioStart } from "./studio-start";

afterEach(cleanup);

it.each(["hover", "focus"])("shows the studio link tooltip on %s", async (action) => {
  const user = userEvent.setup();
  render(<StudioStart />);
  const brand = screen.getByRole("link", { name: /SuperVideo/ });
  expect(brand).toHaveAttribute("id", "studio-brand");
  expect(brand).toHaveAttribute("href", "https://isupervideo.com");
  expect(brand).toHaveAttribute("target", "_top");
  expect(brand).not.toHaveAttribute("title");
  expect(screen.queryByRole("tooltip")).toBeNull();
  if (action === "hover") await user.hover(brand);
  else await user.tab();
  expect(await screen.findByRole("tooltip")).toHaveTextContent("返回创视台");
});
