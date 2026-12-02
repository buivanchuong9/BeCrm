import 'reflect-metadata';
import { readdirSync, statSync } from 'fs';
import { join } from 'path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from './public.decorator';

export interface RouteInfo {
  id: string;
  controller: string;
  handler: string;
  method: RequestMethod;
  isPublic: boolean;
  controllerClass: Function;
  handlerFn: Function;
}

const SRC_ROOT = join(__dirname, '..', '..');

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return controllerFiles(path);
    return name.endsWith('.controller.ts') ? [path] : [];
  });
}

/** Every HTTP handler of every controller, read from Nest's own route metadata
 * so a new route is picked up without anyone listing it. */
export function collectRoutes(): RouteInfo[] {
  const routes: RouteInfo[] = [];
  for (const file of controllerFiles(SRC_ROOT)) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const exported = require(file) as Record<string, unknown>;
    for (const value of Object.values(exported)) {
      if (typeof value !== 'function' || !Reflect.hasMetadata(PATH_METADATA, value)) continue;
      const proto = value.prototype as Record<string, unknown>;
      for (const key of Object.getOwnPropertyNames(proto)) {
        const handler = proto[key];
        if (typeof handler !== 'function' || !Reflect.hasMetadata(METHOD_METADATA, handler)) continue;
        routes.push({
          id: `${value.name}.${key}`,
          controller: value.name,
          handler: key,
          method: Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod,
          isPublic: Boolean(
            Reflect.getMetadata(IS_PUBLIC_KEY, handler) ?? Reflect.getMetadata(IS_PUBLIC_KEY, value),
          ),
          controllerClass: value,
          handlerFn: handler,
        });
      }
    }
  }
  return routes;
}
