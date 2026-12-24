import { parentPort } from "node:worker_threads";
import type { Request } from "./protocol.ts";
import { handle } from "./worker.ts";

parentPort!.on("message", (request: Request) => handle(request, (reply) => parentPort!.postMessage(reply)));
