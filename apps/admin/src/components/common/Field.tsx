import { useId, type ComponentProps, type ReactNode } from 'react';
import { Input, Label, NativeSelect } from '@/components/ui/input';
import { cn } from '@/lib/utils';

function Wrap({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

type Shared = { label: string; wrapClassName?: string; onValue: (value: string) => void };

/** A labelled text-like input that reports its value as a string. */
export function TextField({ label, wrapClassName, onValue, ...props }: Shared & Omit<ComponentProps<'input'>, 'onChange'>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} className={wrapClassName}>
      <Input id={id} onChange={(e) => onValue(e.target.value)} {...props} />
    </Wrap>
  );
}

/** A labelled dropdown over `[value, text]` pairs; `empty` adds a blank first choice. */
export function SelectField({
  label,
  wrapClassName,
  onValue,
  options,
  empty,
  ...props
}: Shared & Omit<ComponentProps<'select'>, 'onChange'> & { options: Array<[string, string]>; empty?: string }) {
  const id = useId();
  return (
    <Wrap id={id} label={label} className={wrapClassName}>
      <NativeSelect id={id} onChange={(e) => onValue(e.target.value)} {...props}>
        {empty !== undefined ? <option value="">{empty}</option> : null}
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </NativeSelect>
    </Wrap>
  );
}
