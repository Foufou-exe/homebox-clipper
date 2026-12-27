import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import Tooltip from '@/ui/components/Tooltip.vue';

const tooltip = () =>
  mount(Tooltip, {
    props: { text: 'Historique' },
    slots: { default: '<button type="button">x</button>' },
    attachTo: document.body,
  });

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
    expect(escape()).toBe(true);
    await nextTick();
    expect(wrapper.classes()).toContain('dismissed');
    expect(document.activeElement).toBe(button);
    // Nothing left to close: this one is for the popup.
    expect(escape()).toBe(false);
  });

  it('leaves Escape to the popup when it is not shown', () => {
    tooltip();
    expect(escape()).toBe(false);
  });

  it('comes back once the keyboard has left the button', async () => {
    const wrapper = tooltip();
    wrapper.find('button').element.focus();
    escape();
    await nextTick();
    await wrapper.trigger('focusout');
    expect(wrapper.classes()).not.toContain('dismissed');
  });

  it('closes on a click, and stays closed while the pointer is still there', async () => {
    const wrapper = tooltip();
    await wrapper.find('button').trigger('click');
    expect(wrapper.classes()).toContain('dismissed');
    // The click sent the keyboard elsewhere (the history opens); the pointer has not moved.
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
    escape();
    await nextTick();
    await wrapper.trigger('pointerleave');
    expect(wrapper.classes()).toContain('dismissed');
  });
});
