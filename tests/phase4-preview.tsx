// Render actual UI components with the fake services supplied by the preview harness.
// This file is outside the app router and cannot expose a production preview route.
import { AppFrame } from "../src/components/AppFrame";
import AdminLayout from "../src/app/admin/(protected)/layout";
import Dashboard from "../src/app/admin/(protected)/page";
import Camera from "../src/app/video-recording-start/page";
import Login from "../src/app/login/page";
export async function preview(kind: "admin" | "camera" | "login") {
  const content = kind === "admin" ? await AdminLayout({ children: await Dashboard() }) : kind === "camera" ? <Camera /> : <Login />;
  return <AppFrame>{content}</AppFrame>;
}
