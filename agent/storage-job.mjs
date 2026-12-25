import { parentPort, workerData } from "node:worker_threads";
import { measure } from "./storage.mjs";
measure(workerData, (data) => parentPort.postMessage(data));
