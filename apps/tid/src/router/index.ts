import { createRouter, createWebHistory } from "vue-router";

import FlexView from "../views/FlexView.vue";
import HomeView from "../views/HomeView.vue";
import MonthView from "../views/MonthView.vue";
import SettingsView from "../views/SettingsView.vue";
import SkatView from "../views/SkatView.vue";
import VacationView from "../views/VacationView.vue";
import WeekView from "../views/WeekView.vue";
import YearView from "../views/YearView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", name: "home", component: HomeView },
    { path: "/month/:year/:month", name: "month", component: MonthView, meta: { wide: true } },
    { path: "/week/:year/:week", name: "week", component: WeekView, meta: { wide: true } },
    { path: "/year/:year", name: "year", component: YearView },
    { path: "/vacation", name: "vacation", component: VacationView },
    { path: "/flex", name: "flex", component: FlexView },
    { path: "/skat", name: "skat", component: SkatView },
    { path: "/settings", name: "settings", component: SettingsView },
  ],
});
