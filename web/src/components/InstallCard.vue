<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "@/components/Icon.vue";
import { canPrompt, dismiss, installed, isIos, promptInstall, wasDismissed } from "@/shared/install";

const hidden = ref(wasDismissed());
const hint = ref(false);
const ios = isIos();
// Show when installable in one tap, or on iPhone (where we can only explain), and not yet installed.
const visible = computed(() => !hidden.value && !installed.value && (canPrompt.value || ios));

async function add() {
  if (canPrompt.value) await promptInstall();
  else hint.value = !hint.value;
}
function close() {
  dismiss();
  hidden.value = true;
}
</script>

<template>
  <div v-if="visible" class="card install">
    <div style="display: flex; align-items: center; gap: 12px">
      <div class="avatar" style="background: var(--accent-soft); color: var(--accent)"><Icon name="plus" :size="22" /></div>
      <div style="flex: 1; min-width: 0">
        <div style="font-weight: 600">Иконка на главном экране</div>
        <div class="faint">Откроется как приложение, без адресной строки</div>
      </div>
    </div>
    <div style="display: flex; gap: 8px; margin-top: 12px">
      <button class="btn" style="flex: 1" @click="add">Добавить</button>
      <button class="btn ghost" @click="close">Не нужно</button>
    </div>
    <ol v-if="hint" class="sub" style="margin: 12px 0 0; padding-left: 20px; line-height: 1.6">
      <li>Внизу Safari нажмите «Поделиться» (квадрат со стрелкой).</li>
      <li>Выберите «На экран Домой».</li>
      <li>Нажмите «Добавить».</li>
    </ol>
  </div>
</template>
