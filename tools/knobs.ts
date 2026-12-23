import { COMPONENT_TEMPLATES, getComponent } from '../../../src/graph/components.ts';
for (const id of process.argv.slice(2)) { const c: any = getComponent(id); console.log(id, c.durationTicks, '|', (c.controls ?? c.knobs ?? []).map((k: any) => `${k.id ?? k.name}=${JSON.stringify(k.default ?? k.value ?? k.swatch)}`).join(' ')); }
