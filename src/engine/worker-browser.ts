import type { Request } from "./protocol.ts";
import { handle } from "./worker.ts";

onmessage = (event: MessageEvent<Request>) => handle(event.data, (reply) => postMessage(reply));
