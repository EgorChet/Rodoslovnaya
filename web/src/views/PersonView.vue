<script setup lang="ts">
import { askConfirm } from "@/shared/confirm";
import { computed, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import type { Relation } from "@core/edit";
import Icon from "@/components/Icon.vue";
import EditSheet from "@/components/EditSheet.vue";
import MarriageSheet from "@/components/MarriageSheet.vue";
import MergeSheet from "@/components/MergeSheet.vue";
import PersonNotes from "@/components/PersonNotes.vue";
import PersonPhotos from "@/components/PersonPhotos.vue";
import PersonRow from "@/components/PersonRow.vue";
import Avatar from "@/components/Avatar.vue";
import { buildQuestions } from "@core/quiz";
import ClampNote from "@/components/ClampNote.vue";
import AvatarLightbox from "@/components/AvatarLightbox.vue";
import AvatarEditor from "@/components/AvatarEditor.vue";
import { dateRu, eventRu, bornWord, diedWord } from "@/shared/format";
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
const avatarEdit = ref(false);
/** How many quiz questions are still open about this person (not counting ones this device skipped). */
const quizLeft = computed(() => {
  if (!tree.tree || !tree.rootId || auth.demo) return 0;
  let skipped: string[] = [];
  try {
    skipped = JSON.parse(localStorage.getItem("rodoslovnaya.quiz.skip") ?? "[]");
  } catch {
    /* ignore */
  }
  return buildQuestions(tree.tree, tree.rootId).filter((q) => (q.personId === id.value || q.partnerId === id.value) && !skipped.includes(q.key)).length;
});
/** A small child has no spouse or children: do not show empty "Муж / Дети" blocks with add buttons. */
const tooYoung = computed(() => {
  const y = p.value?.birth?.date?.year;
  return Boolean(y && !p.value?.death && new Date().getFullYear() - y < 16);
});
const avatarBig = ref(false);
const marrying = ref<string | null>(null);
function marriageText(sp: string): string {
  const m = tree.marriageOf(id.value, sp);
  return m ? [dateRu(m.date), m.place].filter(Boolean).join(", ") : "";
}
/** One tap (after a confirmation) to mark a couple as divorced, or to undo it. The wedding date and place stay as they are. */
async function toggleDivorce(sp: string) {
  const now = tree.divorced(id.value, sp);
  const names = `${tree.name(id.value)} и ${tree.name(sp)}`;
  const ok = await askConfirm(now ? "Снять отметку «в разводе»?" : "Отметить развод?", now ? `${names} снова будут показаны как пара в браке.` : `${names}: пара будет показана как «в разводе». Дети остаются в семье.`, now ? "Да, они в браке" : "Да, в разводе");
  if (!ok) return;
  try {
    const m = tree.marriageOf(id.value, sp);
    await tree.marriage(id.value, sp, { date: m?.date?.text ?? "", place: m?.place ?? "", divorced: !now });
    saved();
  } catch (e) {
    toast.value = e instanceof Error ? e.message : "Не удалось сохранить";
    setTimeout(() => (toast.value = ""), 3000);
  }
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
function avatarDone(m: string) {
  toast.value = m;
  setTimeout(() => (toast.value = ""), 2500);
}
async function share() {
  const url = location.href;
  try {
    if (navigator.share) await navigator.share({ title: tree.name(id.value), url });
    else {
      await navigator.clipboard.writeText(url);
      toast.value = "Ссылка скопирована";
      setTimeout(() => (toast.value = ""), 2000);
    }
  } catch {
    /* cancelled */
  }
}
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
      <div style="display: flex; align-items: center; gap: 14px; margin: 8px 0 12px">
        <div style="position: relative; flex: none">
          <button v-if="p.avatar && !auth.demo" class="avatar-open" :aria-label="`Открыть фото: ${tree.name(id)}`" @click="avatarBig = true"><Avatar :person="p" big /></button>
          <Avatar v-else :person="p" big />
          <button v-if="!auth.demo" class="avatar-badge" aria-label="Фото профиля" @click="avatarEdit = true"><Icon name="camera" :size="16" /></button>
        </div>
        <div style="min-width: 0">
          <h1 class="page-title" style="margin: 0; font-size: 26px">{{ tree.name(id) }}</h1>
          <div class="sub" style="margin-top: 2px">{{ tree.years(id) }}</div>
          <span v-if="rel" class="chip" style="margin-top: 6px">{{ rel }}</span>
          <div v-if="!auth.demo"><button class="link-back" style="min-height: 40px" @click="avatarEdit = true"><Icon name="camera" :size="18" />Фото профиля</button></div>
        </div>
      </div>
      <button class="btn block" style="margin-bottom: 16px" @click="sheet = 'edit'"><Icon name="edit" :size="20" />Изменить данные этого человека</button>

      <div class="pv-grid">
        <div class="pv-1">
          <div class="card">
            <div class="sec" style="margin-bottom: 8px">
              <span class="faint">Даты</span>
              <button class="mini-btn" @click="sheet = 'edit'">Изменить</button>
            </div>
            <div v-if="p.birth" style="margin-bottom: 10px"><div class="faint">{{ bornWord(p.sex) }}</div><div>{{ eventRu(p.birth) }}</div></div>
            <div v-if="p.death && !p.hideDeath"><div class="faint">{{ diedWord(p.sex) }}</div><div>{{ eventRu(p.death) || "дата неизвестна" }}</div></div>
            <div v-if="!p.birth && (!p.death || p.hideDeath)" class="sub">Дат пока нет. Нажмите «Изменить», чтобы добавить.</div>
          </div>
        </div>

        <div class="pv-2">
          <div class="section-title sec">
            <span>Родители</span>
            <span class="sec-actions">
              <button v-if="!fatherId" class="mini-btn" @click="sheet = 'father'">+ Отец</button>
              <button v-if="!motherId" class="mini-btn" @click="sheet = 'mother'">+ Мать</button>
            </span>
          </div>
          <PersonRow v-if="fatherId" :id="fatherId" />
          <PersonRow v-if="motherId" :id="motherId" />
          <p v-if="!fatherId && !motherId" class="sub" style="margin: 0 4px">Не указаны.</p>

          <template v-if="!tooYoung">
          <div class="section-title sec">
            <span>{{ p.sex === "F" ? "Муж" : p.sex === "M" ? "Жена" : "Супруг(а)" }}</span>
            <span class="sec-actions"><button class="mini-btn" @click="sheet = 'spouse'">+ Добавить</button></span>
          </div>
          <p v-if="!spouses.length" class="sub" style="margin: 0 4px">Не указан(а).</p>
          <div v-for="s in spouses" :key="s">
            <PersonRow :id="s" />
            <div class="spouse-meta">
              <span class="status" :class="{ ended: tree.divorced(id, s) }">{{ tree.divorced(id, s) ? "В разводе" : "В браке" }}</span>
              <span v-if="marriageText(s)" class="faint">Свадьба: {{ marriageText(s) }}</span>
            </div>
            <div class="spouse-actions">
              <button class="mini-btn" @click="marrying = s">{{ marriageText(s) ? "Изменить свадьбу" : "Добавить дату свадьбы" }}</button>
              <button v-if="!auth.demo" class="mini-btn" @click="toggleDivorce(s)">{{ tree.divorced(id, s) ? "Снять «в разводе»" : "Отметить развод" }}</button>
            </div>
          </div>

          <div class="section-title sec">
            <span>Дети</span>
            <span class="sec-actions"><button class="mini-btn" @click="sheet = 'child'">+ Добавить ребёнка</button></span>
          </div>
          <p v-if="!childGroups.length" class="sub" style="margin: 0 4px">Не указаны.</p>
          <template v-for="g in childGroups" :key="g.fid">
            <div v-if="childGroups.length > 1 || g.partner" class="faint" style="margin: 10px 4px 4px">
              От брака с {{ g.partner ? tree.name(g.partner) : "неизвестным" }}{{ g.divorced ? " (в разводе)" : "" }}
            </div>
            <PersonRow v-for="c in g.kids" :id="c" :key="c" />
          </template>

          </template>

          <template v-if="siblings.length">
            <div class="section-title">Братья и сёстры</div>
            <PersonRow v-for="s in siblings" :id="s" :key="s" />
          </template>

          <RouterLink v-if="quizLeft" :to="`/quiz?person=${encodeURIComponent(id)}`" class="btn ghost block" style="margin-top: 16px"><Icon name="check" :size="20" />Ответить на вопросы об этом человеке ({{ quizLeft }})</RouterLink>
          <RouterLink :to="`/tree/${encodeURIComponent(id)}`" class="btn ghost block" style="margin-top: 24px"><Icon name="tree" :size="20" />Показать в древе</RouterLink>
          <button class="btn ghost block" style="margin-top: 8px" @click="share">Отправить ссылку на эту страницу</button>
        </div>

        <div class="pv-3">
          <template v-if="p.notes.length">
            <div class="section-title">О человеке</div>
            <ClampNote v-for="(n, i) in p.notes" :key="i" :text="n" />
          </template>
          <PersonPhotos :person-id="id" />
          <PersonNotes :person-id="id" />

          <div class="section">
            <div class="section-title">Ещё</div>
            <template v-if="auth.isAdmin">
              <button class="btn ghost block" @click="merging = true">Объединить с дублем</button>
              <button v-if="!confirmDelete" class="btn danger block" style="margin-top: 8px" @click="confirmDelete = true">Удалить человека</button>
              <div v-else class="card" style="margin-top: 8px">
                <p style="margin: 0 0 10px">Удалить {{ tree.name(id) }}? Связи с родными тоже исчезнут (откатить можно в истории).</p>
                <div style="display: flex; gap: 8px">
                  <button class="btn danger" style="flex: 1" @click="removePerson">Да, удалить</button>
                  <button class="btn ghost" style="flex: 1" @click="confirmDelete = false">Отмена</button>
                </div>
              </div>
            </template>
            <p v-else class="faint" style="margin: 0 4px">Ошиблись? Все изменения записываются в «Историю изменений» («Ещё»), администратор может их отменить.</p>
          </div>
        </div>
      </div>
    </template>
    <p v-else class="sub" style="margin: 20px 4px">{{ tree.loading ? "Загружаем…" : "Человек не найден." }}</p>

    <EditSheet v-if="sheet && p" :person="p" :mode="sheet" @close="sheet = null" @saved="saved" />
    <MarriageSheet v-if="marrying && p" :person-id="id" :spouse-id="marrying" @close="marrying = null" @done="saved()" />
    <AvatarLightbox v-if="avatarBig && p?.avatar" :path="p.avatar" :name="tree.name(id)" @close="avatarBig = false" />
    <AvatarEditor v-if="avatarEdit && p" :person-id="id" @close="avatarEdit = false" @done="avatarDone" />
    <MergeSheet v-if="merging && p" :person="p" @close="merging = false" @done="saved()" />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </main>
</template>
