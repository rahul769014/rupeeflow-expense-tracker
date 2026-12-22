import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Modal } from '../components/common/Modal.jsx';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)}>Open dialog</button>
    <Modal isOpen={open} onClose={() => setOpen(false)} title="Test dialog" footer={<button type="button">Last action</button>}>
      <div className="p-4"><button type="button">First action</button></div>
    </Modal>
  </>;
}

describe('accessible modal keyboard behavior', () => {
  it('traps forward and reverse Tab navigation and restores focus after Escape', async () => {
    render(<ModalHarness />);
    const trigger = screen.getByRole('button', { name: 'Open dialog' });
    trigger.focus();
    fireEvent.click(trigger);
    const close = await screen.findByRole('button', { name: 'Close dialog' });
    const last = screen.getByRole('button', { name: 'Last action' });
    await waitFor(() => expect(close).toHaveFocus());
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
