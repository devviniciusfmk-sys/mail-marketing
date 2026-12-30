import { redirect } from "next/navigation";

// Root: send visitors to the admin dashboard (the admin layout checks the login and
// bounces unauthenticated users to /login).
export default function HomePage() {
  redirect("/dashboard");
}
