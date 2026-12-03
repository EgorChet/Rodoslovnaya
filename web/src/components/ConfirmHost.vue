<script setup lang="ts">
import { confirmState as s } from "@/shared/confirm";
</script>

<template>
  <Transition name="sheet" appear>
    <div v-if="s" class="sheet-back" style="z-index: 90" role="alertdialog" aria-modal="true" @click.self="s.resolve(false)">
      <div class="sheet">
        <div class="sheet-grab"></div>
        <h2>{{ s.title }}</h2>
        <p v-if="s.text" style="margin: 0 0 14px; line-height: 1.5">{{ s.text }}</p>
        <div style="display: flex; gap: 10px">
          <button class="btn ghost" style="flex: 1" @click="s.resolve(false)">Отмена</button>
          <button class="btn danger" style="flex: 1" @click="s.resolve(true)">{{ s.label }}</button>
        </div>
      </div>
    </div>
  </Transition>
</template>
