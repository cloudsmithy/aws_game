// 画一组「块」（lib/html.js 转出来的，或 lib/view.js 算好的卡面、服务详情、角色卡）
Component({
  options: { addGlobalClass: true },
  properties: { list: { type: Array, value: [] }, locked: { type: Boolean, value: false } },
  methods: {
    pick(e) { const { v, off } = e.currentTarget.dataset; if (!off && !this.data.locked) this.triggerEvent('pick', { v }); },
  },
});
