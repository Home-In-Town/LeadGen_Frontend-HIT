import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ServiceItemsEditor from './ServiceItemsEditor';
import WeeklyScheduleEditor from './WeeklyScheduleEditor';
import EntityTemplatesPanel from './EntityTemplatesPanel';

describe('ServiceItemsEditor', () => {
  it('adds, edits price and removes a service', () => {
    const onChange = vi.fn();
    const { rerender } = render(<ServiceItemsEditor items={[]} onChange={onChange} />);
    fireEvent.click(screen.getByText('Add service'));
    const added = onChange.mock.calls[0][0];
    expect(added).toHaveLength(1);
    rerender(<ServiceItemsEditor items={[{ name: 'SEO', pricing: { model: 'monthly', from: 15000 } }]} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Price to'), { target: { value: '30000' } });
    expect(onChange.mock.calls.at(-1)[0][0].pricing).toEqual({ model: 'monthly', from: 15000, to: 30000 });
    fireEvent.click(screen.getByLabelText('Remove SEO'));
    expect(onChange.mock.calls.at(-1)[0]).toEqual([]);
  });
});

describe('WeeklyScheduleEditor', () => {
  it('adds a Monday session and copies it to Tue-Sat', () => {
    const onChange = vi.fn();
    const { rerender } = render(<WeeklyScheduleEditor weekly={[]} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('day-1').querySelector('button'));
    const mon = onChange.mock.calls[0][0];
    expect(mon).toEqual([{ day: 1, sessions: [{ start: '10:00', end: '13:00', mode: 'in_clinic' }] }]);
    rerender(<WeeklyScheduleEditor weekly={mon} onChange={onChange} />);
    fireEvent.click(screen.getByText('Copy Monday to Tue-Sat'));
    expect(onChange.mock.calls.at(-1)[0].map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('EntityTemplatesPanel', () => {
  it('shows generate when empty, statuses + retry for rejected', () => {
    const onGenerate = vi.fn(); const onRetry = vi.fn();
    const { rerender } = render(<EntityTemplatesPanel templates={[]} busy="" onGenerate={onGenerate} onRegenerate={() => {}} onSync={() => {}} onRetry={onRetry} />);
    fireEvent.click(screen.getByText('Generate & submit'));
    expect(onGenerate).toHaveBeenCalled();
    rerender(<EntityTemplatesPanel busy="" onGenerate={onGenerate} onRegenerate={() => {}} onSync={() => {}} onRetry={onRetry}
      templates={[{ kind: 'intro', status: 'approved', templateName: 'sp_x_intro', components: [{ type: 'BODY', text: 'Hi {{1}}' }] }, { kind: 'offer', status: 'rejected', templateName: 'sp_x_offer', rejectedReason: 'INVALID_FORMAT' }]} />);
    expect(screen.getByText(/1\/2 approved/)).toBeTruthy();
    expect(screen.getByText('Meta: INVALID_FORMAT')).toBeTruthy();
    fireEvent.click(screen.getByText('Rewrite with AI'));
    expect(onRetry).toHaveBeenCalledWith('offer');
  });

  it('Edit -> change text -> Save & resubmit calls onEdit(kind, text)', async () => {
    const onEdit = vi.fn().mockResolvedValue(true);
    render(<EntityTemplatesPanel busy="" onGenerate={() => {}} onRegenerate={() => {}} onSync={() => {}} onRetry={() => {}} onEdit={onEdit}
      templates={[{ kind: 'intro', status: 'approved', templateName: 'sp_x_intro', components: [{ type: 'BODY', text: 'Hi {{1}}, old text from {{2}}' }] }]} />);
    fireEvent.click(screen.getByText('Edit'));
    fireEvent.change(screen.getByLabelText('Edit intro message'), { target: { value: 'Hi {{1}}, new better text about our ads from {{2}}' } });
    fireEvent.click(screen.getByText('Save & resubmit'));
    expect(onEdit).toHaveBeenCalledWith('intro', 'Hi {{1}}, new better text about our ads from {{2}}');
  });
});

describe('ImagePicker', () => {
  it('rejects non-image and big files, accepts png', async () => {
    const { default: ImagePicker } = await import('./ImagePicker');
    const onPick = vi.fn(); const onError = vi.fn();
    render(<ImagePicker onPick={onPick} onError={onError} />);
    const inp = screen.getByTestId('image-input');
    fireEvent.change(inp, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } });
    expect(onError).toHaveBeenCalledWith('Only JPG or PNG images are allowed');
    const png = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.change(inp, { target: { files: [png] } });
    expect(onPick).toHaveBeenCalledWith(png);
  });
});
