import { redirect } from "next/navigation";

// Root: send visitors to the admin dashboard (auth worker will gate this and
// bounce unauthenticated users to /login).
export default function HomePage() {
  redirect("/dashboard");
}
