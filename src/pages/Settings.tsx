/**
 * Profile, appearance, categories, payment methods, and data export.
 *
 * @module settings
 */
import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ConfirmDelete } from '@/components/ConfirmDelete';
import { IconButton, PageHead } from '@/components/money/parts';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { COVERS, useTheme } from '@/contexts/ThemeContext';
import {
  useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory,
  usePaymentMethods, useCreatePaymentMethod, useUpdatePaymentMethod, useDeletePaymentMethod,
} from '@/hooks/useMoneyData';
import { auth as authApi, transactions as transactionsApi, type Category, type PaymentMethod, type PaymentMethodCategory } from '@/lib/api';
import { Check, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { preventAccidentalDialogClose } from '@/lib/utils';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { SettingsSkeleton } from '@/components/skeletons/pages';
import { MessagesCard } from '@/components/money/MessagesCard';
import { AiKeySettings } from '@completeos/ui';
import { session, GATEWAY_URL } from '@/lib/session';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

export default function Settings() {
  // Reads the shared query cache rather than re-fetching, so the page shows
  // one skeleton instead of each card popping in separately.
  const { isLoading: categoriesLoading } = useCategories();
  const { isLoading: paymentMethodsLoading } = usePaymentMethods();

  return (
    <>
      <PageHead title="Settings">Your name, how MoneyOS looks, and the lists you choose from.</PageHead>
      <div className="mo-wrap mo-page">
        {categoriesLoading || paymentMethodsLoading ? <SettingsSkeleton /> : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-2">
            <div className="mo-stack"><ProfileCard /><AppearanceCard /><MessagesCard /><DataExportCard /></div>
            <div className="mo-stack"><CategoriesCard /><PaymentMethodsCard /><AiKeysCard /></div>
          </div>
        )}
      </div>
    </>
  );
}

/** One AI key for the whole ecosystem - the same panel every app shows,
 *  writing to the shared identity store. */
function AiKeysCard() {
  return (
    <Card>
      <CardContent className="pt-4 sm:pt-6">
        <AiKeySettings baseUrl={GATEWAY_URL} getAccessToken={() => session.getAccessToken()} />
      </CardContent>
    </Card>
  );
}

function ProfileCard() {
  const { user, refreshUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [currency, setCurrency] = useState(user?.default_currency || 'INR');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await authApi.updateMe({ display_name: displayName, default_currency: currency });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label>Display name</Label>
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <div>
          <Label>Currency</Label>
          <Select value={currency} onValueChange={setCurrency}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Button onClick={save} disabled={saving}>Save changes</Button>
      </CardContent>
    </Card>
  );
}

function AppearanceCard() {
  const { theme, toggleTheme, cover, setCover } = useTheme();
  return (
    <Card>
      <CardHeader><CardTitle>Looks</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="dark-mode">Dark</Label>
          <Switch id="dark-mode" checked={theme === 'dark'} onCheckedChange={toggleTheme} />
        </div>
        <div>
          <p className="mb-2 font-semibold">Colour of the cover</p>
          <div className="flex flex-wrap gap-2">
            {COVERS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={cover === c.id}
                onClick={() => setCover(c.id)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border-2 px-3 font-semibold', cover === c.id ? 'border-[color:var(--mo-line)] bg-muted' : 'border-transparent hover:bg-muted')}
              >
                <span className="h-5 w-5 rounded-full border border-[color:var(--mo-line)]" style={{ backgroundColor: c.swatch }} />
                {c.label}
                {cover === c.id && <Check aria-hidden="true" className="h-4 w-4" />}
              </button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function EditableChip({ label, canEdit, onEdit, onDelete }: { label: string; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  if (!canEdit) return <span className="mo-tag inline-flex min-h-9 items-center">{label}</span>;
  return (
    <span className="mo-tag inline-flex items-center bg-muted pr-0">
      {label}
      <IconButton icon={Pencil} className="-my-0.5 ml-1 !h-9 !w-9" label={`Rename ${label}`} onClick={onEdit} />
      <IconButton icon={Trash2} tone="danger" className="-my-0.5 !h-9 !w-9" label={`Delete ${label}`} onClick={onDelete} />
    </span>
  );
}

function CategoriesCard() {
  const { data: expenseCategories = [] } = useCategories('expense');
  const { data: incomeCategories = [] } = useCategories('income');
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [deleting, setDeleting] = useState<Category | undefined>(undefined);
  const [editing, setEditing] = useState<Category | undefined>(undefined);
  const [editName, setEditName] = useState('');

  const add = async () => {
    if (!name.trim()) return;
    try {
      await createCategory.mutateAsync({ name: name.trim(), kind });
      setName('');
      toast.success('Category added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const saveEdit = async () => {
    if (!editing || !editName.trim()) return;
    try {
      await updateCategory.mutateAsync({ id: editing.id, payload: { name: editName.trim() } });
      toast.success('Category renamed');
      setEditing(undefined);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const renderList = (list: Category[]) => (
    <div className="flex flex-wrap gap-2">
      {list.map((c) => (
        <EditableChip
          key={c.id}
          label={c.name}
          canEdit={!c.is_system}
          onEdit={() => { setEditing(c); setEditName(c.name); }}
          onDelete={() => setDeleting(c)}
        />
      ))}
    </div>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>What your entries are filed under. The ones you add can be renamed.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Select value={kind} onValueChange={(v) => setKind(v as 'expense' | 'income')}>
            <SelectTrigger className="w-32 shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="expense">Expense</SelectItem><SelectItem value="income">Income</SelectItem></SelectContent>
          </Select>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" onKeyDown={(e) => e.key === 'Enter' && add()} />
          <IconButton icon={Plus} tone="solid" className="self-center" label="Add it to the list" onClick={add} />
        </div>
        <div>
          <p className="mb-1 font-semibold">Expense</p>
          {renderList(expenseCategories)}
        </div>
        <div>
          <p className="mb-1 font-semibold">Income</p>
          {renderList(incomeCategories)}
        </div>
      </CardContent>

      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(undefined)} title={`Delete "${deleting?.name}"?`} onConfirm={() => deleteCategory.mutateAsync(deleting!.id)}>
        Entries that used it stay, without this category.
      </ConfirmDelete>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent {...preventAccidentalDialogClose}>
          <DialogHeader><DialogTitle>Rename category</DialogTitle></DialogHeader>
          <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && saveEdit()} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(undefined)}>Cancel</Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

const PAYMENT_METHOD_CATEGORIES: { value: PaymentMethodCategory; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank', label: 'Bank' },
  { value: 'other', label: 'Other' },
];

function PaymentMethodsCard() {
  const { data: methods = [] } = usePaymentMethods();
  const createMethod = useCreatePaymentMethod();
  const updateMethod = useUpdatePaymentMethod();
  const deleteMethod = useDeletePaymentMethod();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<PaymentMethodCategory>('upi');
  const [deleting, setDeleting] = useState<PaymentMethod | undefined>(undefined);
  const [editing, setEditing] = useState<PaymentMethod | undefined>(undefined);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<PaymentMethodCategory>('upi');

  const add = async () => {
    if (!name.trim()) return;
    try {
      await createMethod.mutateAsync({ name: name.trim(), category });
      setName('');
      toast.success('Payment method added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  const saveEdit = async () => {
    if (!editing || !editName.trim()) return;
    try {
      await updateMethod.mutateAsync({ id: editing.id, payload: { name: editName.trim(), category: editCategory } });
      toast.success('Payment method updated');
      setEditing(undefined);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment methods</CardTitle>
        <CardDescription>How you paid. Shown when you write an entry.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Select value={category} onValueChange={(v) => setCategory(v as PaymentMethodCategory)}>
            <SelectTrigger className="w-32 shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>{PAYMENT_METHOD_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
          </Select>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Jupiter, Slice" onKeyDown={(e) => e.key === 'Enter' && add()} />
          <IconButton icon={Plus} tone="solid" className="self-center" label="Add it to the list" onClick={add} />
        </div>
        <div className="flex flex-wrap gap-2">
          {methods.map((pm) => (
            <EditableChip
              key={pm.id}
              label={pm.name}
              canEdit={!pm.is_system}
              onEdit={() => { setEditing(pm); setEditName(pm.name); setEditCategory(pm.category); }}
              onDelete={() => setDeleting(pm)}
            />
          ))}
        </div>
      </CardContent>

      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(undefined)} title={`Delete "${deleting?.name}"?`} onConfirm={() => deleteMethod.mutateAsync(deleting!.id)}>
        Entries that used it stay, without this payment method.
      </ConfirmDelete>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(undefined)}>
        <DialogContent {...preventAccidentalDialogClose}>
          <DialogHeader><DialogTitle>Edit payment method</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
            <Select value={editCategory} onValueChange={(v) => setEditCategory(v as PaymentMethodCategory)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PAYMENT_METHOD_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(undefined)}>Cancel</Button>
            <Button onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function downloadBlob(content: string, mimeType: string, fileName: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  // The anchor must be in the DOM for the click to fire everywhere, and the
  // object URL must outlive the handler: revoking it synchronously races the
  // browser starting to read the blob.
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? '' : Array.isArray(v) ? v.join('; ') : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => escape(r[h])).join(','))].join('\n');
}

function DataExportCard() {
  const [exporting, setExporting] = useState<'json' | 'csv' | null>(null);

  const exportData = async (format: 'json' | 'csv') => {
    setExporting(format);
    try {
      const all = await transactionsApi.list({ limit: 5000 });
      const dateStamp = new Date().toISOString().slice(0, 10);
      if (format === 'json') {
        downloadBlob(JSON.stringify(all, null, 2), 'application/json', `moneyos-transactions-${dateStamp}.json`);
      } else {
        downloadBlob(toCsv(all as unknown as Array<Record<string, unknown>>), 'text/csv', `moneyos-transactions-${dateStamp}.csv`);
      }
      toast.success('Export downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your data</CardTitle>
        <CardDescription>Take every entry with you, any time.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => exportData('csv')} disabled={!!exporting}>
          <Download className="mr-2 h-4 w-4" />Export as CSV
        </Button>
        <Button variant="outline" onClick={() => exportData('json')} disabled={!!exporting}>
          <Download className="mr-2 h-4 w-4" />Export as JSON
        </Button>
      </CardContent>
    </Card>
  );
}
