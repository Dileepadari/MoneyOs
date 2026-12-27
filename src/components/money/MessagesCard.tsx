/**
 * Which phones and mailboxes may send in what the bank says, and how to set
 * each of them up.
 *
 * @module slips
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Copy, EyeOff, Mail, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ConfirmDelete } from '@/components/ConfirmDelete';
import { IconButton } from '@/components/money/parts';
import { useAddCaptureSource, useCaptureSources, useIgnoredAccountActions, useIgnoredAccounts, useRemoveCaptureSource } from '@/hooks/useMoneyData';
import { formatDateTime } from '@/lib/format';
import { mailScript } from '@/lib/mailScript';
import { preventAccidentalDialogClose } from '@/lib/utils';
import { CAPTURE_URL, type CaptureSource } from '@/lib/api';

export function MessagesCard() {
  const { data: sources = [] } = useCaptureSources();
  const addSource = useAddCaptureSource();
  const removeSource = useRemoveCaptureSource();
  const [made, setMade] = useState<{ kind: CaptureSource['kind']; token: string }>();
  const [removing, setRemoving] = useState<CaptureSource>();
  const card = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();
  useEffect(() => { if (hash === '#messages') setTimeout(() => card.current?.scrollIntoView({ block: 'start' }), 50); }, [hash]);

  const add = async (kind: CaptureSource['kind']) => {
    const name = kind === 'phone' ? 'My phone' : 'My mailbox';
    const same = sources.filter((s) => s.name.startsWith(name)).length;
    try {
      const { token } = await addSource.mutateAsync({ name: same ? `${name} ${same + 1}` : name, kind });
      setMade({ kind, token });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    }
  };

  return (
    <Card id="messages" ref={card} className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Bank messages</CardTitle>
        <CardDescription>Your phone or mailbox sends in what the bank says, and it waits under To check until you add it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {sources.map((s) => (
          <div key={s.id} className="mo-entry">
            <div className="min-w-0">
              <p className="mo-entry-what">{s.name}</p>
              <p className="text-sm">{s.last_seen_at ? `Last heard from ${formatDateTime(s.last_seen_at)}` : 'Nothing has come in yet'}</p>
            </div>
            <span />
            <div className="mo-entry-acts"><IconButton icon={Trash2} tone="danger" label={`Remove ${s.name}`} onClick={() => setRemoving(s)} /></div>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={addSource.isPending} onClick={() => add('phone')}><Smartphone aria-hidden="true" className="h-4 w-4" />Add a phone</Button>
          <Button variant="outline" disabled={addSource.isPending} onClick={() => add('email')}><Mail aria-hidden="true" className="h-4 w-4" />Add a mailbox</Button>
        </div>
        <Ignored />
      </CardContent>

      <Dialog open={!!made} onOpenChange={(o) => !o && setMade(undefined)}>
        <DialogContent {...preventAccidentalDialogClose} aria-describedby={undefined}>
          <DialogHeader><DialogTitle>{made?.kind === 'email' ? 'Set up your mailbox' : 'Set up your phone'}</DialogTitle></DialogHeader>
          {made?.kind === 'phone' && <PhoneSteps token={made.token} />}
          {made?.kind === 'email' && <MailSteps token={made.token} />}
          <DialogFooter><Button onClick={() => setMade(undefined)}>I have copied it</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete open={!!removing} onClose={() => setRemoving(undefined)} title={`Remove ${removing?.name}?`} onConfirm={() => removeSource.mutateAsync(removing!.id)}>
        It can no longer send anything in. Payments it already sent stay.
      </ConfirmDelete>
    </Card>
  );
}

/** Accounts that write to the same mailbox but belong to somebody else. */
function Ignored() {
  const { data: ignored = [] } = useIgnoredAccounts();
  const { add, remove } = useIgnoredAccountActions();
  const [number, setNumber] = useState('');
  const [name, setName] = useState('');
  const failed = (err: unknown) => toast.error(err instanceof Error ? err.message : 'Something went wrong');

  const save = (e: FormEvent) => {
    e.preventDefault();
    add.mutate({ number, name }, {
      onSuccess: ({ cleared }) => {
        setNumber(''); setName('');
        toast.success(cleared ? `Ignored from now on. ${cleared} waiting ${cleared === 1 ? 'payment' : 'payments'} left out.` : 'Ignored from now on');
      },
      onError: failed,
    });
  };

  return (
    <section aria-labelledby="ignored-title" className="space-y-2 pt-3">
      <h3 id="ignored-title" className="font-semibold">Accounts to ignore</h3>
      <p className="text-sm">For an account that is not yours but writes to the same mailbox or phone. Its messages are thrown away and never kept.</p>
      {ignored.map((a) => (
        <div key={a.tail} className="mo-entry">
          <p className="mo-entry-what min-w-0">{a.name ? `${a.name}, ending ${a.tail}` : `Ending ${a.tail}`}</p>
          <span />
          <div className="mo-entry-acts"><IconButton icon={Trash2} tone="danger" label={`Stop ignoring the account ending ${a.tail}`} disabled={remove.isPending} onClick={() => remove.mutate(a.tail, { onError: failed })} /></div>
        </div>
      ))}
      <form onSubmit={save} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input aria-label="Last four digits of the account" placeholder="Last 4 digits" inputMode="numeric" maxLength={20} required value={number} onChange={(e) => setNumber(e.target.value)} />
        <Input aria-label="Whose it is" placeholder="Whose, like Dad" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="outline" disabled={add.isPending} className="col-span-2 sm:col-span-1"><EyeOff aria-hidden="true" className="h-4 w-4" />Ignore</Button>
      </form>
    </section>
  );
}

function Copyable({ children, name }: { children: string; name: string }) {
  const copy = () => navigator.clipboard.writeText(children).then(() => toast.success(`${name} copied`), () => toast.error('Could not copy. Select it by hand.'));
  return <div className="mo-copy"><code>{children}</code><IconButton icon={Copy} label={`Copy ${name.toLowerCase()}`} onClick={copy} /></div>;
}
const Step = ({ children }: { children: ReactNode }) => <li>{children}</li>;

function PhoneSteps({ token }: { token: string }) {
  return (
    <div className="space-y-3">
      <p>For Android, with the MacroDroid app. On an iPhone, add your mailbox instead.</p>
      <ol className="mo-steps">
        <Step>In MacroDroid, add a macro. For the trigger pick <b>Notification</b>, then <b>Notification Received</b>. Choose only your messages app and FamApp.</Step>
        <Step>For the action pick <b>HTTP Request</b>, method <b>POST</b>, with this address:<Copyable name="Address">{CAPTURE_URL}</Copyable></Step>
        <Step>Add a header called <b>Authorization</b>. This key is shown only once:<Copyable name="Key">{`Bearer ${token}`}</Copyable></Step>
        <Step>Set the content type to <b>text/plain</b>. For the body, use the <b>...</b> menu to put the notification title on the first line and its text on the second.</Step>
        <Step>Save it. The phone only wakes it when one of those apps shows a message, so nothing runs in between.</Step>
      </ol>
    </div>
  );
}

function MailSteps({ token }: { token: string }) {
  const from = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  return (
    <div className="space-y-3">
      <p>This runs inside your own Google account, so your phone does nothing. It looks at bank mail only, and starts with the last three months.</p>
      <ol className="mo-steps">
        <Step>Open script.google.com with the Gmail your bank writes to, and start a new project.</Step>
        <Step>Replace what is there with this. The key inside is shown only once:<Copyable name="Script">{mailScript(CAPTURE_URL, token, from)}</Copyable></Step>
        <Step>Save, choose <b>setUp</b> at the top and press <b>Run</b>. Google asks you to allow it to read your mail.</Step>
      </ol>
    </div>
  );
}
