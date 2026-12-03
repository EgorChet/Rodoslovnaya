<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import type { Relation } from "@core/edit";
import Icon from "@/components/Icon.vue";
import EditSheet from "@/components/EditSheet.vue";
import MarriageSheet from "@/components/MarriageSheet.vue";
import MergeSheet from "@/components/MergeSheet.vue";
import PersonNotes from "@/components/PersonNotes.vue";
import PersonRow from "@/components/PersonRow.vue";
import { dateRu, eventRu, initials } from "@/shared/format";
import { useAuth } from "@/stores/auth";
import { useTree } from "@/stores/tree";

const tree = useTree();
const auth = useAuth();
const route = useRoute();
const router = useRouter();

const id = computed(() => decodeURIComponent(String(route.params.id)));
const p = computed(() => tree.person(id.value));
const [fatherId, motherId] = [computed(() => tree.fatherMother(id.value)[0]), computed(() => tree.fatherMother(id.value)[1])];
const rel = computed(() => tree.relation(id.value));
const spouses = computed(() => tree.spouses(id.value));
const children = computed(() => tree.children(id.value));
const siblings = computed(() => tree.siblings(id.value));

const sheet = ref<"edit" | Relation | null>(null);
const merging = ref(false);
const marrying = ref<string | null>(null);
function marriageText(sp: string): string {
  const m = tree.marriageOf(id.value, sp);
  const base = m ? [dateRu(m.date), m.place].filter(Boolean).join(", ") : "";
  return [base, tree.divorced(id.value, sp) ? "в разводе" : ""].filter(Boolean).join(" · ");
}
/** Children grouped by marriage, so "daughter from the first marriage" and "from the second" stay apart. */
const childGroups = computed(() => {
  const t = tree.tree;
  const out: { fid: string; partner?: string; divorced: boolean; kids: string[] }[] = [];
  if (!t || !p.value) return out;
  for (const fid of p.value.spouseFamilyIds) {
    const f = t.families[fid];
    if (!f || !f.childIds.length) continue;
    out.push({ fid, partner: f.husbandId === id.value ? f.wifeId : f.husbandId, divorced: Boolean(f.divorced), kids: f.childIds });
  }
  return out;
});
const confirmDelete = ref(false);
async function removePerson() {
  try {
    await tree.remove(id.value);
    void router.replace("/");
  } catch (e) {
    toast.value = e instanceof Error ? e.message : "Не удалось удалить";
    setTimeout(() => (toast.value = ""), 3000);
  }
}
const toast = ref("");
function saved(newId?: string) {
  toast.value = "Сохранено";
  setTimeout(() => (toast.value = ""), 2000);
  if (newId) void router.push(`/person/${encodeURIComponent(newId)}`);
}
</script>

<template>
  <main class="page">
    <button class="link-back" @click="router.back()"><Icon name="back" :size="20" />Назад</button>

    <template v-if="p">
      <div style="display: flex; align-items: center; gap: 14px; margin: 8px 0 16px">
        <div class="avatar big" :class="p.sex">{{ initials(p) }}</div>
        <div style="min-width: 0">
          <h1 class="page-title" style="margin: 0; font-size: 26px">{{ tree.name(id) }}</h1>
          <div class="sub" style="margin-top: 2px">{{ tree.years(id) }}</div>
          <span v-if="rel" class="chip" style="margin-top: 6px">{{ rel }}</span>
        </div>
      </div>

      <div class="card">
        <div v-if="p.birth" style="margin-bottom: 10px"><div class="faint">Родился(лась)</div><div>{{ eventRu(p.birth) }}</div></div>
        <div v-if="p.death && !p.hideDeath"><div class="faint">Умер(ла)</div><div>{{ eventRu(p.death) || "дата неизвестна" }}</div></div>
        <div v-if="!p.birth && (!p.death || p.hideDeath)" class="sub">Дат пока нет.</div>
      </div>

      <div v-if="p.notes.length" class="section-title">Заметки</div>
      <div v-for="(n, i) in p.notes" :key="i" class="card" style="white-space: pre-wrap; font-size: 16px; line-height: 1.55">{{ n }}</div>

      <div class="section-title">Родители</div>
      <PersonRow v-if="fatherId" :id="fatherId" />
      <PersonRow v-if="motherId" :id="motherId" />
      <p v-if="!fatherId && !motherId" class="sub" style="margin: 0 4px">Не указаны.</p>

      <template v-if="spouses.length">
        <div class="section-title">{{ p.sex === "F" ? "Муж" : p.sex === "M" ? "Жена" : "Супруг(а)" }}</div>
        <div v-for="s in spouses" :key="s">
          <PersonRow :id="s" />
          <button v-if="!auth.demo" class="link-back" style="min-height: 40px; margin-left: 6px" @click="marrying = s">
            {{ marriageText(s) ? `Свадьба: ${marriageText(s)}. Изменить` : "Добавить дату и место свадьбы" }}
          </button>
        </div>
      </template>

      <template v-for="g in childGroups" :key="g.fid">
        <div class="section-title">
          {{ childGroups.length > 1 || g.partner ? `Дети${g.partner ? " от брака с " + tree.name(g.partner) : ""}${g.divorced ? " (в разводе)" : ""}` : "Дети" }}
        </div>
        <PersonRow v-for="c in g.kids" :id="c" :key="c" />
      </template>

      <template v-if="siblings.length">
        <div class="section-title">Братья и сёстры</div>
        <PersonRow v-for="s in siblings" :id="s" :key="s" />
      </template>

      <RouterLink :to="`/tree/${encodeURIComponent(id)}`" class="btn ghost block" style="margin-top: 24px"><Icon name="tree" :size="20" />Показать в древе</RouterLink>

      <PersonNotes :person-id="id" />

      <div v-if="!auth.demo" class="section">
        <div class="section-title">Дополнить информацию</div>
        <button class="btn block" @click="sheet = 'edit'"><Icon name="edit" :size="20" />Изменить данные</button>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px">
          <button v-if="!fatherId" class="btn ghost" @click="sheet = 'father'">+ Отец</button>
          <button v-if="!motherId" class="btn ghost" @click="sheet = 'mother'">+ Мать</button>
          <button class="btn ghost" @click="sheet = 'spouse'">+ Супруг(а)</button>
          <button class="btn ghost" @click="sheet = 'child'">+ Ребёнок</button>
        </div>
        <template v-if="auth.isAdmin">
          <button class="btn ghost block" style="margin-top: 8px" @click="merging = true">Объединить с дублем</button>
          <button v-if="!confirmDelete" class="btn danger block" style="margin-top: 8px" @click="confirmDelete = true">Удалить человека</button>
          <div v-else class="card" style="margin-top: 8px">
            <p style="margin: 0 0 10px">Удалить {{ tree.name(id) }}? Связи с родными тоже исчезнут (откатить можно в истории).</p>
            <div style="display: flex; gap: 8px">
              <button class="btn danger" style="flex: 1" @click="removePerson">Да, удалить</button>
              <button class="btn ghost" style="flex: 1" @click="confirmDelete = false">Отмена</button>
            </div>
          </div>
        </template>
      </div>
    </template>
    <p v-else class="sub" style="margin: 20px 4px">{{ tree.loading ? "Загружаем…" : "Человек не найден." }}</p>

    <EditSheet v-if="sheet && p" :person="p" :mode="sheet"  @close="sheet = null" @saved="saved" />
    <MarriageSheet v-if="marrying && p" :person-id="id" :spouse-id="marrying" @close="marrying = null" @done="saved()" />
    <MergeSheet v-if="merging && p" :person="p" @close="merging = false" @done="saved()" />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </main>
</template>
