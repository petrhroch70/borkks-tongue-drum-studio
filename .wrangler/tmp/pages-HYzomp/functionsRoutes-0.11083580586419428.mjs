import { onRequestDelete as __api_account_ts_onRequestDelete } from "/home/claude/tonguedrum/functions/api/account.ts"
import { onRequestPost as __api_change_password_ts_onRequestPost } from "/home/claude/tonguedrum/functions/api/change-password.ts"
import { onRequestPost as __api_login_ts_onRequestPost } from "/home/claude/tonguedrum/functions/api/login.ts"
import { onRequestPost as __api_logout_ts_onRequestPost } from "/home/claude/tonguedrum/functions/api/logout.ts"
import { onRequestGet as __api_me_ts_onRequestGet } from "/home/claude/tonguedrum/functions/api/me.ts"
import { onRequestGet as __api_practice_ts_onRequestGet } from "/home/claude/tonguedrum/functions/api/practice.ts"
import { onRequestPost as __api_practice_ts_onRequestPost } from "/home/claude/tonguedrum/functions/api/practice.ts"
import { onRequestGet as __api_progress_ts_onRequestGet } from "/home/claude/tonguedrum/functions/api/progress.ts"
import { onRequestPut as __api_progress_ts_onRequestPut } from "/home/claude/tonguedrum/functions/api/progress.ts"
import { onRequestPost as __api_register_ts_onRequestPost } from "/home/claude/tonguedrum/functions/api/register.ts"
import { onRequest as __api_account_ts_onRequest } from "/home/claude/tonguedrum/functions/api/account.ts"
import { onRequest as __api_change_password_ts_onRequest } from "/home/claude/tonguedrum/functions/api/change-password.ts"
import { onRequest as __api_login_ts_onRequest } from "/home/claude/tonguedrum/functions/api/login.ts"
import { onRequest as __api_logout_ts_onRequest } from "/home/claude/tonguedrum/functions/api/logout.ts"
import { onRequest as __api_me_ts_onRequest } from "/home/claude/tonguedrum/functions/api/me.ts"
import { onRequest as __api_practice_ts_onRequest } from "/home/claude/tonguedrum/functions/api/practice.ts"
import { onRequest as __api_progress_ts_onRequest } from "/home/claude/tonguedrum/functions/api/progress.ts"
import { onRequest as __api_register_ts_onRequest } from "/home/claude/tonguedrum/functions/api/register.ts"

export const routes = [
    {
      routePath: "/api/account",
      mountPath: "/api",
      method: "DELETE",
      middlewares: [],
      modules: [__api_account_ts_onRequestDelete],
    },
  {
      routePath: "/api/change-password",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_change_password_ts_onRequestPost],
    },
  {
      routePath: "/api/login",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_login_ts_onRequestPost],
    },
  {
      routePath: "/api/logout",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_logout_ts_onRequestPost],
    },
  {
      routePath: "/api/me",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_me_ts_onRequestGet],
    },
  {
      routePath: "/api/practice",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_practice_ts_onRequestGet],
    },
  {
      routePath: "/api/practice",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_practice_ts_onRequestPost],
    },
  {
      routePath: "/api/progress",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_progress_ts_onRequestGet],
    },
  {
      routePath: "/api/progress",
      mountPath: "/api",
      method: "PUT",
      middlewares: [],
      modules: [__api_progress_ts_onRequestPut],
    },
  {
      routePath: "/api/register",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_register_ts_onRequestPost],
    },
  {
      routePath: "/api/account",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_account_ts_onRequest],
    },
  {
      routePath: "/api/change-password",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_change_password_ts_onRequest],
    },
  {
      routePath: "/api/login",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_login_ts_onRequest],
    },
  {
      routePath: "/api/logout",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_logout_ts_onRequest],
    },
  {
      routePath: "/api/me",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_me_ts_onRequest],
    },
  {
      routePath: "/api/practice",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_practice_ts_onRequest],
    },
  {
      routePath: "/api/progress",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_progress_ts_onRequest],
    },
  {
      routePath: "/api/register",
      mountPath: "/api",
      method: "",
      middlewares: [],
      modules: [__api_register_ts_onRequest],
    },
  ]