import { useState, type FormEvent } from 'react';
import type { Settings } from '../../shared/api';
import type { TreeIndex } from '../../shared/tree-index';
import { errorMessage } from '../api';
import { AdminOnly } from '../components/AdminOnly';
import { buttonClass } from '../components/button-class';
import { useConfirm } from '../components/confirm-context';
import { Field, RadioList, TextInput } from '../components/form';
import { PersonPicker } from '../components/PersonPicker';
import { TreeGate } from '../components/tree';
import { Button, Card, CardTitle, ErrorBox, Notice, PageHeader } from '../components/ui';
import { useUpdateSettings } from '../mutations';
import { useOffline } from '../offline/network';

export function SettingsPage() {
  return (
    <AdminOnly>
      <TreeGate>
        {(index) => (
          <div className="mx-auto max-w-2xl space-y-5">
            <SettingsForm index={index} />
            <ExportCard />
          </div>
        )}
      </TreeGate>
    </AdminOnly>
  );
}

function SettingsForm({ index }: { index: TreeIndex }) {
  const current = index.tree.settings;
  const [settings, setSettings] = useState<Settings>(current);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = useUpdateSettings();
  const confirm = useConfirm();
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSaved(false);
    setSettings((s) => ({ ...s, [key]: value }));
  };
  const rootChanged = (current.rootPersonId ?? null) !== (settings.rootPersonId ?? null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (rootChanged && current.rootPersonId) {
      const ok = await confirm({
        title: 'Đổi thủy tổ?',
        body: 'Đời của mọi người trong gia phả sẽ được tính lại.',
        action: 'Đổi thủy tổ',
      });
      if (!ok) return;
    }
    update.mutate(settings, { onSuccess: () => setSaved(true), onError: (err) => setError(errorMessage(err)) });
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <PageHeader title="Cài đặt" />

      <Card className="space-y-5">
        <Field label="Tên dòng họ" hint='Hiện ở trang chủ, ví dụ "Họ Nguyễn Đình – làng Phú Thượng"'>
          <TextInput value={settings.clanName} onChange={(e) => set('clanName', e.target.value)} maxLength={200} />
        </Field>
        <Field label="Thủy tổ" hint="Người đứng đầu gia phả (đời 1). Đời của mọi người được tính từ người này." group>
          <PersonPicker
            index={index}
            value={settings.rootPersonId}
            onChange={(id) => set('rootPersonId', id)}
            label="Tìm người làm thủy tổ"
          />
        </Field>
      </Card>

      <Card className="space-y-5">
        <CardTitle>Ngày giỗ</CardTitle>
        <Field label="Người mất vào tháng nhuận" group>
          <RadioList
            label="Người mất vào tháng nhuận"
            value={settings.gioRules.leapMonth}
            onChange={(v) => set('gioRules', { ...settings.gioRules, leapMonth: v })}
            options={[
              { value: 'regular', label: 'Làm giỗ vào tháng thường cùng số', description: 'Cách làm phổ biến' },
              {
                value: 'leap-if-exists',
                label: 'Năm nào có đúng tháng nhuận đó thì làm vào tháng nhuận',
                description: 'Các năm khác làm vào tháng thường',
              },
            ]}
          />
        </Field>
        <Field label="Người mất ngày 30 mà năm đó tháng chỉ có 29 ngày" group>
          <RadioList
            label="Người mất ngày 30"
            value={settings.gioRules.missingDay30}
            onChange={(v) => set('gioRules', { ...settings.gioRules, missingDay30: v })}
            options={[
              { value: 'last-day', label: 'Làm giỗ ngày 29 (ngày cuối tháng)', description: 'Cách làm phổ biến' },
              { value: 'next-day', label: 'Làm giỗ mùng 1 tháng sau' },
            ]}
          />
        </Field>
      </Card>

      <Card className="space-y-3">
        <CardTitle>Âm lịch trước năm 1976</CardTitle>
        <p className="text-stone-600">
          Từ năm 1968 miền Bắc tính âm lịch theo giờ Hà Nội; miền Nam dùng lịch cũ (giờ Bắc Kinh) đến hết năm 1975.
          Vài ngày âm lịch trong khoảng 1968–1975 vì thế khác nhau giữa hai miền (ví dụ Tết Mậu Thân 1968). Chọn theo nơi
          dòng họ sinh sống thời đó, để đổi đúng ngày mất dương lịch ra ngày giỗ.
        </p>
        <RadioList
          label="Mốc âm lịch"
          value={settings.calendarCutoverYear}
          onChange={(v) => set('calendarCutoverYear', v)}
          options={[
            { value: 1968, label: 'Miền Bắc (từ 1968)' },
            { value: 1976, label: 'Miền Nam (từ 1976)' },
            ...(![1968, 1976].includes(settings.calendarCutoverYear)
              ? [{ value: settings.calendarCutoverYear, label: `Từ ${settings.calendarCutoverYear}` }]
              : []),
          ]}
        />
      </Card>

      {error && <ErrorBox>{error}</ErrorBox>}
      {saved && <Notice>Đã lưu cài đặt.</Notice>}
      <Button type="submit" disabled={update.isPending} className="min-w-32">
        Lưu cài đặt
      </Button>
    </form>
  );
}

/** Tải toàn bộ gia phả về máy thành một file JSON (GET /api/export.json). */
function ExportCard() {
  const offline = useOffline();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const fileName = `giapha-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
  return (
    <Card className="space-y-3">
      <CardTitle>Tải dữ liệu</CardTitle>
      <p className="text-stone-600">
        Tải toàn bộ gia phả (người, hôn nhân, con cái, cài đặt) về máy thành một file JSON, để cất giữ ở nơi khác hoặc
        chuyển sang app khác. File không chứa tài khoản, mật khẩu và nhật ký thay đổi.
      </p>
      {offline ? (
        <p className="text-stone-600">Cần có mạng để tải dữ liệu.</p>
      ) : (
        <a
          href="/api/export.json"
          download={fileName}
          className={buttonClass('secondary')}
        >
          Tải dữ liệu (JSON)
        </a>
      )}
    </Card>
  );
}
