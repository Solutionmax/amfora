import { redirect } from "next/navigation";

/** Customization moved inside Settings, under Look. */
export default function CustomizationPage() {
  redirect("/settings/customization");
}
