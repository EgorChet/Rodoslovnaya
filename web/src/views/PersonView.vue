<script setup lang="ts">
import { askConfirm } from "@/shared/confirm";
import { computed, ref, watch } from "vue";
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
const tab = ref<"family" | "photos" | "notes">("family");
const menu = ref(false);
watch(id, () => {
  tab.value = "family";
  menu.value = false;
});
function menuDo(fn: () => void) {
  menu.value = false;
  fn();
}
async function removePerson() {
  menu.value = false;
  if (!(await askConfirm(`Удалить ${tree.name(id.value)}?`, "Связи с родными тоже исчезнут. Откатить можно в «Истории изменений».", "Да, удалить"))) return;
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
      <section class="hero">
        <div class="hero-top">
          <div class="hero-av">
            <button v-if="p.avatar && !auth.demo" class="avatar-open" :aria-label="`Открыть фото: ${tree.name(id)}`" @click="avatarBig = true"><Avatar :person="p" big /></button>
            <Avatar v-else :person="p" big />
            <button v-if="!auth.demo" class="avatar-badge" aria-label="Фото профиля" @click="avatarEdit = true"><Icon name="camera" :size="16" /></button>
          </div>
          <div class="hero-main">
            <h1 class="page-title hero-name">{{ tree.name(id) }}</h1>
            <div class="hero-sub">
              <span v-if="tree.years(id)">{{ tree.years(id) }}</span>
              <span v-if="rel" class="chip">{{ rel }}</span>
            </div>
          </div>
        </div>

        <div class="hero-facts">
          <div v-if="p.birth"><span class="faint">{{ bornWord(p.sex) }}</span> {{ eventRu(p.birth) }}</div>
          <div v-if="p.death && !p.hideDeath"><span class="faint">{{ diedWord(p.sex) }}</span> {{ eventRu(p.death) || "дата неизвестна" }}</div>
          <button v-if="!p.birth && (!p.death || p.hideDeath)" class="link-back" style="min-height: 40px" @click="sheet = 'edit'">Добавить даты</button>
        </div>

        <div class="hero-actions">
          <button class="btn" @click="sheet = 'edit'"><Icon name="edit" :size="20" />Изменить</button>
          <RouterLink :to="`/tree/${encodeURIComponent(id)}`" class="btn ghost"><Icon name="tree" :size="20" />В древе</RouterLink>
          <button class="btn ghost hero-more" aria-label="Ещё" @click="menu = true"><Icon name="dots" :size="22" /></button>
        </div>
      </section>

      <div class="seg tabs" role="tablist" aria-label="Разделы страницы">
        <button role="tab" :class="{ on: tab === 'family' }" :aria-selected="tab === 'family'" @click="tab = 'family'">Семья</button>
        <button role="tab" :class="{ on: tab === 'photos' }" :aria-selected="tab === 'photos'" @click="tab = 'photos'">Фото</button>
        <button role="tab" :class="{ on: tab === 'notes' }" :aria-selected="tab === 'notes'" @click="tab = 'notes'">Заметки</button>
      </div>

      <!-- FAMILY -->
      <div v-if="tab === 'family'" class="fam">
        <div>
          <div class="section-title sec" style="margin-top: 0">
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
            <div v-for="s in spouses" :key="s" class="spouse">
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
          </template>
        </div>

        <div>
          <template v-if="!tooYoung">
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
        </div>
      </div>

      <!-- PHOTOS -->
      <PersonPhotos v-else-if="tab === 'photos'" :person-id="id" />

      <!-- NOTES -->
      <div v-else>
        <template v-if="p.notes.length">
          <div class="section-title" style="margin-top: 0">О человеке</div>
          <ClampNote v-for="(n, i) in p.notes" :key="i" :text="n" />
        </template>
        <PersonNotes :person-id="id" />
      </div>
    </template>
    <p v-else class="sub" style="margin: 20px 4px">{{ tree.loading ? "Загружаем…" : "Человек не найден." }}</p>

    <!-- the rare actions live here, so the page itself stays calm -->
    <Transition name="sheet" appear>
      <div v-if="menu && p" class="sheet-back" @click.self="menu = false">
        <div class="sheet">
          <div class="sheet-grab"></div>
          <h2>{{ tree.name(id) }}</h2>
          <button v-if="!auth.demo" class="row menu" style="width: 100%; text-align: left" @click="menuDo(() => (avatarEdit = true))">
            <span class="menu-ico"><Icon name="camera" :size="22" /></span><span class="main"><span class="name">Фото профиля</span><span class="meta">Выбрать или снять, подвинуть в круге</span></span>
          </button>
          <button class="row menu" style="width: 100%; text-align: left; margin-top: 8px" @click="menuDo(share)">
            <span class="menu-ico"><Icon name="share" :size="22" /></span><span class="main"><span class="name">Отправить ссылку</span><span class="meta">Откроется у тех, кто знает пароль</span></span>
          </button>
          <button v-if="quizLeft" class="row menu" style="width: 100%; text-align: left; margin-top: 8px" @click="menuDo(() => router.push(`/quiz?person=${encodeURIComponent(id)}`))">
            <span class="menu-ico"><Icon name="check" :size="22" /></span><span class="main"><span class="name">Ответить на вопросы ({{ quizLeft }})</span><span class="meta">Коротко о том, чего не хватает</span></span>
          </button>
          <template v-if="auth.isAdmin">
            <button class="row menu" style="width: 100%; text-align: left; margin-top: 8px" @click="menuDo(() => (merging = true))">
              <span class="menu-ico"><Icon name="relation" :size="22" /></span><span class="main"><span class="name">Объединить с дублем</span><span class="meta">Если один человек записан дважды</span></span>
            </button>
            <button class="row menu" style="width: 100%; text-align: left; margin-top: 8px" @click="removePerson">
              <span class="menu-ico" style="color: var(--danger)"><Icon name="trash" :size="22" /></span><span class="main"><span class="name" style="color: var(--danger)">Удалить человека</span><span class="meta">С подтверждением, можно откатить</span></span>
            </button>
          </template>
          <p v-else class="faint" style="margin: 12px 4px 0">Ошиблись? Все изменения записываются в «Историю изменений», администратор может их отменить.</p>
          <button class="btn ghost block" style="margin-top: 14px" @click="menu = false">Закрыть</button>
        </div>
      </div>
    </Transition>

    <EditSheet v-if="sheet && p" :person="p" :mode="sheet" @close="sheet = null" @saved="saved" />
    <MarriageSheet v-if="marrying && p" :person-id="id" :spouse-id="marrying" @close="marrying = null" @done="saved()" />
    <AvatarLightbox v-if="avatarBig && p?.avatar" :path="p.avatar" :name="tree.name(id)" @close="avatarBig = false" />
    <AvatarEditor v-if="avatarEdit && p" :person-id="id" @close="avatarEdit = false" @done="avatarDone" />
    <MergeSheet v-if="merging && p" :person="p" @close="merging = false" @done="saved()" />
    <div v-if="toast" class="toast">{{ toast }}</div>
  </main>
</template>
