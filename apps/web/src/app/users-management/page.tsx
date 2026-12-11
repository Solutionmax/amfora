import { redirect } from "next/navigation";

/** Users and groups each have their own page now. Old links and bookmarks land on Users. */
export default function UsersManagementPage() {
  redirect("/users");
}
