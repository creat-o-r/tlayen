/**
 * Schema IR Composer: merges independent Apps, Traits, and cross-app Trait Extensions
 * into a single CompiledCellSchema + auto-generated AI/MCP tool specs.
 */

import {
  KERNEL_INTENTS,
  type AppDef,
  type CompiledCellSchema,
  type CompiledEntity,
  type CompiledIntent,
  type CompiledRegister,
  type CompiledShell,
  type CompiledTrait,
  type CompiledUiSurface,
  type EntityViewColumn,
  type FieldDef,
  type McpToolDef,
  type TraitExtensionDef,
} from "./ir";

function fieldToJsonSchema(field: FieldDef): Record<string, unknown> {
  const prop: Record<string, unknown> = {
    description: field.hint ? `${field.label}. ${field.hint}` : field.label,
  };
  switch (field.type) {
    case "string":
    case "text":
    case "email":
    case "date":
    case "ref":
    case "handle":
    case "blobRef":
      prop.type = "string";
      if (field.refTrait && !String(prop.description).includes(field.refTrait)) {
        prop.description = `${String(prop.description)} (Ref with trait ${field.refTrait})`;
      }
      break;
    case "list":
      prop.type = "array";
      break;
    case "struct":
      prop.type = "object";
      break;
    case "number":
    case "currency":
      prop.type = "number";
      if (field.min !== undefined) prop.minimum = field.min;
      if (field.max !== undefined) prop.maximum = field.max;
      break;
    case "integer":
      prop.type = "integer";
      if (field.min !== undefined) prop.minimum = field.min;
      if (field.max !== undefined) prop.maximum = field.max;
      break;
    case "boolean":
      prop.type = "boolean";
      break;
    case "enum":
      prop.type = "string";
      if (field.options) prop.enum = field.options;
      break;
  }
  return prop;
}

function intentToMcpTool(intent: CompiledIntent): McpToolDef {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];

  for (const field of intent.fields) {
    properties[field.name] = fieldToJsonSchema(field);
    if (field.required) {
      required.push(field.name);
    }
  }

  return {
    name: intent.id.replace(/\./g, "_"),
    intentId: intent.id,
    appId: intent.appId,
    description: intent.description,
    inputSchema: {
      type: "object",
      properties,
      required,
    },
  };
}

export function composeApps(apps: AppDef[]): CompiledCellSchema {
  const traits: Record<string, CompiledTrait> = {};
  const rawEntities: Array<CompiledEntity & { _rawAppId: string }> = [];
  const extensions: Array<{ ext: TraitExtensionDef; fromAppId: string }> = [];
  const intents: Record<string, CompiledIntent> = {};
  const registers: Record<string, CompiledRegister> = {};
  const uiSurfaces: CompiledUiSurface[] = [];
  const shells: Record<string, CompiledShell> = {};

  for (const kernelIntent of KERNEL_INTENTS) {
    intents[kernelIntent.id] = {
      ...kernelIntent,
      fields: kernelIntent.fields.map((f) => ({ ...f })),
    };
  }

  for (const app of apps) {
    for (const trait of app.traits ?? []) {
      if (traits[trait.id]) {
        throw new Error(`Duplicate trait id "${trait.id}" in app "${app.id}"`);
      }
      traits[trait.id] = {
        ...trait,
        appId: app.id,
        fields: trait.fields.map((f) => ({
          ...f,
          sourceAppId: app.id,
          sourceTraitId: trait.id,
        })),
      };
    }

    for (const ext of app.traitExtensions ?? []) {
      extensions.push({ ext, fromAppId: app.id });
    }

    for (const entity of app.entities ?? []) {
      if (rawEntities.some((e) => e.id === entity.id)) {
        throw new Error(`Duplicate entity id "${entity.id}" in app "${app.id}"`);
      }
      rawEntities.push({
        ...entity,
        appId: app.id,
        _rawAppId: app.id,
        traits: [...entity.traits],
        fields: entity.fields.map((f) => ({
          ...f,
          sourceAppId: app.id,
        })),
        listColumns: entity.listColumns ? entity.listColumns.map((c) => ({ ...c })) : undefined,
        actionIntentIds: entity.actionIntentIds ? [...entity.actionIntentIds] : undefined,
        rowActionIntents: entity.rowActionIntents ? entity.rowActionIntents.map((a) => ({ ...a })) : undefined,
        appliedTraits: [],
        allFields: [],
        effectiveListColumns: [],
      });
    }

    for (const intent of app.intents ?? []) {
      if (intents[intent.id]) {
        throw new Error(`Duplicate intent id "${intent.id}" in app "${app.id}"`);
      }
      intents[intent.id] = {
        ...intent,
        appId: app.id,
        fields: intent.fields.map((f) => ({ ...f, sourceAppId: app.id })),
      };
    }

    for (const reg of app.registers ?? []) {
      if (registers[reg.id]) {
        throw new Error(`Duplicate register id "${reg.id}" in app "${app.id}"`);
      }
      registers[reg.id] = {
        ...reg,
        appId: app.id,
      };
    }

    for (const surface of app.uiSurfaces ?? []) {
      const { excludeViews, ...restSurface } = surface;
      uiSurfaces.push({
        ...restSurface,
        appId: app.id,
        ...(excludeViews ? { excludeViews: [...excludeViews] } : {}),
      });
    }

    for (const shell of app.shells ?? []) {
      if (shells[shell.id]) {
        throw new Error(`Duplicate shell id "${shell.id}" in app "${app.id}"`);
      }
      const { requiredEntities, onboarding, ...restShell } = shell;
      shells[shell.id] = {
        ...restShell,
        appId: app.id,
        claimedEntities: [...shell.claimedEntities],
        ...(requiredEntities ? { requiredEntities: [...requiredEntities] } : {}),
        ...(onboarding
          ? {
              onboarding: {
                ...(onboarding.headline ? { headline: onboarding.headline } : {}),
                milestones: onboarding.milestones.map((m) => ({
                  ...m,
                  ...(m.prefill ? { prefill: { ...m.prefill } } : {}),
                })),
              },
            }
          : {}),
        tabs: shell.tabs.map((t) => {
          const { registerIds, allowedIntents, kpis, quickActions, badge, ...restTab } = t;
          return {
            ...restTab,
            ...(registerIds ? { registerIds: [...registerIds] } : {}),
            ...(allowedIntents ? { allowedIntents: [...allowedIntents] } : {}),
            ...(kpis ? { kpis: kpis.map((k) => ({ ...k })) } : {}),
            ...(quickActions ? { quickActions: quickActions.map((a) => ({ ...a })) } : {}),
            ...(badge ? { badge: { ...badge } } : {}),
          };
        }),
      };
    }
  }

  const entities: Record<string, CompiledEntity> = {};
  for (const entity of rawEntities) {
    const fieldNames = new Set<string>();
    const allFields: FieldDef[] = [];
    const appliedTraits: CompiledEntity["appliedTraits"] = [];

    const addField = (field: FieldDef, context: string) => {
      if (fieldNames.has(field.name)) {
        throw new Error(
          `Field collision "${field.name}" on entity "${entity.id}" (${context})`,
        );
      }
      fieldNames.add(field.name);
      allFields.push(field);
    };

    for (const field of entity.fields) {
      addField(field, `entity ${entity.id}`);
    }

    for (const traitId of entity.traits) {
      const trait = traits[traitId];
      if (!trait) {
        throw new Error(`Unknown trait "${traitId}" referenced by entity "${entity.id}"`);
      }
      appliedTraits.push({
        traitId: trait.id,
        label: trait.label,
        sourceAppId: trait.appId,
        viaExtension: false,
      });
      for (const field of trait.fields) {
        addField(field, `trait ${trait.id}`);
      }
    }

    entities[entity.id] = {
      id: entity.id,
      appId: entity.appId,
      label: entity.label,
      pluralLabel: entity.pluralLabel,
      description: entity.description,
      consistency: entity.consistency,
      titleField: entity.titleField,
      traits: [...entity.traits],
      fields: entity.fields,
      listColumns: entity.listColumns,
      viewMode: entity.viewMode,
      navHidden: entity.navHidden,
      createIntentId: entity.createIntentId,
      actionIntentIds: entity.actionIntentIds ? [...entity.actionIntentIds] : undefined,
      rowActionIntents: entity.rowActionIntents
        ? entity.rowActionIntents.map((a) => ({ ...a }))
        : undefined,
      archive: entity.archive ? { ...entity.archive } : undefined,
      liveDraft: entity.liveDraft ? { ...entity.liveDraft } : undefined,
      appliedTraits,
      allFields,
      effectiveListColumns: [],
    };
  }

  // Apply cross-app Trait Extensions (zero-fork composition, supporting "*" wildcard)
  for (const { ext, fromAppId } of extensions) {
    const trait = traits[ext.traitId];
    if (!trait) {
      throw new Error(
        `Trait extension from app "${fromAppId}" references unknown trait "${ext.traitId}"`,
      );
    }

    let targets: CompiledEntity[];
    if (ext.targetEntityId === "*") {
      const excluded = new Set(ext.excludeEntityIds ?? []);
      targets = Object.values(entities).filter((e) => !excluded.has(e.id));
    } else {
      const entity = entities[ext.targetEntityId];
      if (!entity) {
        if (ext.optional === true) {
          continue;
        }
        throw new Error(
          `Trait extension from app "${fromAppId}" targets unknown entity "${ext.targetEntityId}"`,
        );
      }
      targets = [entity];
    }

    for (const entity of targets) {
      if (entity.appliedTraits.some((t) => t.traitId === trait.id)) {
        continue;
      }
      const existingNames = new Set(entity.allFields.map((f) => f.name));
      for (const field of trait.fields) {
        if (existingNames.has(field.name)) {
          throw new Error(
            `Field collision "${field.name}" on entity "${entity.id}" from extension trait "${trait.id}"`,
          );
        }
        existingNames.add(field.name);
        entity.allFields.push(field);
      }
      entity.traits.push(trait.id);
      entity.appliedTraits.push({
        traitId: trait.id,
        label: trait.label,
        sourceAppId: fromAppId,
        viaExtension: true,
      });
    }
  }

  // Compute effective list columns (entity base columns + applied trait listColumns)
  for (const entity of Object.values(entities)) {
    const baseCols: EntityViewColumn[] = entity.listColumns
      ? entity.listColumns.map((c) => ({ ...c }))
      : entity.fields.slice(0, 4).map((f) => ({
          field: f.name,
          label: f.label,
          format: "text" as const,
        }));
    const seen = new Set(baseCols.map((c) => c.field));
    for (const applied of entity.appliedTraits) {
      const trait = traits[applied.traitId];
      for (const col of trait?.listColumns ?? []) {
        if (!seen.has(col.field)) {
          seen.add(col.field);
          baseCols.push({ ...col });
        }
      }
    }
    entity.effectiveListColumns = baseCols;
  }

  // Append optional non-required fields from viaExtension traits onto intents that opt in
  for (const intent of Object.values(intents)) {
    if (!intent.includeExtensionTraitFields || !intent.targetEntityId) continue;
    const entity = entities[intent.targetEntityId];
    if (!entity) continue;
    const seen = new Set(intent.fields.map((f) => f.name));
    for (const applied of entity.appliedTraits) {
      if (!applied.viaExtension) continue;
      const trait = traits[applied.traitId];
      for (const field of trait?.fields ?? []) {
        if (field.required || seen.has(field.name)) continue;
        seen.add(field.name);
        intent.fields.push({ ...field });
      }
    }
  }

  const mcpTools = Object.values(intents).map(intentToMcpTool);

  return {
    version: "sovereign-cell-ir/v1",
    apps: apps.map((a) => ({
      id: a.id,
      version: a.version,
      label: a.label,
      description: a.description,
      ...(a.uiModuleUrl ? { uiModuleUrl: a.uiModuleUrl } : {}),
      capabilities: {
        writeEntities: [...(a.capabilities?.writeEntities ?? [])],
        emitRegisters: [...(a.capabilities?.emitRegisters ?? [])],
        commentTraits: [...(a.capabilities?.commentTraits ?? [])],
      },
      scope: {
        optionalBridges: [...(a.scope?.optionalBridges ?? [])],
        polymorphicTraits: [...(a.scope?.polymorphicTraits ?? [])],
        claimedShells: [...(a.scope?.claimedShells ?? [])],
      },
    })),
    traits,
    entities,
    intents,
    registers,
    uiSurfaces,
    shells,
    mcpTools,
  };
}
