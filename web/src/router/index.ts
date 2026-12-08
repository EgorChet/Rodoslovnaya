import { createRouter, createWebHistory } from "vue-router";
import { useAuth } from "@/stores/auth";

function hasChosenMe(): boolean {
  try {
    return Boolean(localStorage.getItem("rodoslovnaya.me") || localStorage.getItem("rodoslovnaya.me.skipped"));
  } catch {
    return true;
  }
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: "/login", name: "login", component: () => import("@/views/LoginView.vue"), meta: { public: true } },
    { path: "/who", name: "who", component: () => import("@/views/WhoView.vue") },
    { path: "/", name: "home", component: () => import("@/views/HomeView.vue") },
    { path: "/tree/:id?", name: "tree", component: () => import("@/views/TreeView.vue") },
    { path: "/person/:id", name: "person", component: () => import("@/views/PersonView.vue") },
    { path: "/timeline", name: "timeline", component: () => import("@/views/TimelineView.vue") },
    { path: "/photos", name: "photos", component: () => import("@/views/PhotosView.vue") },
    { path: "/help", name: "help", component: () => import("@/views/HelpView.vue") },
    { path: "/quiz", name: "quiz", component: () => import("@/views/QuizView.vue") },
    { path: "/relation", name: "relation", component: () => import("@/views/RelationView.vue") },
    { path: "/stats", name: "stats", component: () => import("@/views/StatsView.vue") },
    { path: "/history", name: "history", component: () => import("@/views/HistoryView.vue") },
    { path: "/more", name: "more", component: () => import("@/views/MoreView.vue") },
    { path: "/:rest(.*)*", redirect: "/" },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach((to) => {
  const auth = useAuth();
  if (!to.meta.public && !auth.signedIn) return { name: "login" };
  if (to.name === "login" && auth.signedIn) return { name: "home" };
  // First visit on this device: ask who the visitor is, so the tree centres on them.
  if (auth.isBranch && to.name === "who") return { name: "home" };
  if (auth.signedIn && to.name !== "who" && !to.meta.public && !auth.isBranch && !hasChosenMe()) return { name: "who" };
});
