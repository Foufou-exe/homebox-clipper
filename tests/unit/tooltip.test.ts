import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import Tooltip from '@/ui/components/Tooltip.vue';

const tooltip = () =>
  mount(Tooltip, {
    props: { text: 'Historique' },
    slots: { default: '<button type="button">x</button>' },
    attachTo: document.body,
  });

/** No stylesheet in the tests: what CSS does to the label, on screen or not. */
function onScreen(wrapper: ReturnType<typeof tooltip>, visible = true): void {
  const label = wrapper.find('[aria-hidden="true"]').element as HTMLElement;
  label.style.visibility = visible ? 'visible' : 'hidden';
}

/** Escape as the popup receives it; the browser closes the popup unless it is prevented. */
function escape(): boolean {
  const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true, bubbles: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('the tooltip of an icon button', () => {
  afterEach(() => (document.body.innerHTML = ''));

  it('puts its text next to the button, silent for screen readers: the button has its own name', () => {
    const wrapper = tooltip();
    const text = wrapper.find('[aria-hidden="true"]');
    expect(text.text()).toBe('Historique');
    expect(wrapper.find('button').element.contains(text.element)).toBe(false);
  });

  it('closes on Escape without moving the keyboard, and keeps the popup open', async () => {
    const wrapper = tooltip();
    const button = wrapper.find('button').element;
    button.focus();
    onScreen(wrapper);
    expect(escape()).toBe(true);
    await nextTick();
    expect(wrapper.classes()).toContain('dismissed');
    expect(document.activeElement).toBe(button);
    // Nothing left to close: this one is for the popup.
    expect(escape()).toBe(false);
  });

  it('leaves Escape to the popup while nothing is on screen, the wait before it shows included', () => {
    const wrapper = tooltip();
    wrapper.find('button').element.focus();
    onScreen(wrapper, false);
    expect(escape()).toBe(false);
  });

  it('comes back once the keyboard has left the button', async () => {
    const wrapper = tooltip();
    wrapper.find('button').element.focus();
    onScreen(wrapper);
    escape();
    await nextTick();
    await wrapper.trigger('focusout');
    expect(wrapper.classes()).not.toContain('dismissed');
  });

  it('closes as the pointer presses, and stays closed while it is still there', async () => {
    const wrapper = tooltip();
    await wrapper.find('button').trigger('pointerdown');
    expect(wrapper.classes()).toContain('dismissed');
    // The click that follows sends the keyboard elsewhere (the history opens); the pointer has not moved.
    const hovered = vi.spyOn(wrapper.element, 'matches').mockReturnValue(true);
    await wrapper.trigger('focusout');
    expect(wrapper.classes()).toContain('dismissed');
    hovered.mockRestore();
    await wrapper.trigger('pointerleave');
    expect(wrapper.classes()).not.toContain('dismissed');
  });

  it('stays closed when the pointer passes over a dismissed button that holds the keyboard', async () => {
    const wrapper = tooltip();
    wrapper.find('button').element.focus();
    onScreen(wrapper);
    escape();
    await nextTick();
    await wrapper.trigger('pointerleave');
    expect(wrapper.classes()).toContain('dismissed');
  });
});
