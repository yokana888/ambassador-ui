export class ReactContentForm {
    activate(model) {
        this.value = model.value;
        this.onSave = model.onSave;
    }

    saveCallback() {
        this.onSave(this.value);
        this.status = 'Draf diperbarui.';
    }
}