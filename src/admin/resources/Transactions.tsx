import { TextInput, SelectInput, AutocompleteInput } from '../components/ShadcnInputs';
import { AdminTable, AdminPagination } from '../components/AdminTable';
import { FinanceHeading } from '../components/FinanceHeading';
import {
  List,
  TextField,
  DateField,
  Filter,
  ReferenceField,
  ReferenceInput,
  FunctionField,
} from 'react-admin';
import { Box, Chip, Stack, Typography, Divider } from '@mui/material';
import { Colors } from '@/constants/Colors';
import StatusChip from '../components/StatusChip';
import {
  ResponsiveList,
  CardHeader,
  CardRow,
  IconAvatar,
  useRecord,
} from '../components/MobileListCard';

// Rows come from the admin_payments view: the transactions ledger plus the
// incoming stay and commission payments, each tagged with a category.

const formatXaf = (n: number | string | null | undefined) => {
  const num = Number(n ?? 0);
  const sign = num >= 0 ? '+' : '';
  return `${sign}${Math.round(num).toLocaleString('en-US')} XAF`;
};

type Tone = 'primary' | 'success' | 'warning' | 'error' | 'neutral';

const CATEGORIES: Record<string, { label: string; color: 'primary' | 'secondary' | 'success' | 'warning' | 'default' }> = {
  visit: { label: 'Visit', color: 'primary' },
  stay: { label: 'Stay', color: 'secondary' },
  commission: { label: 'Commission', color: 'success' },
  withdrawal: { label: 'Withdrawal', color: 'warning' },
  other: { label: 'Other', color: 'default' },
};

const TYPES: Record<string, { label: string; icon: string; tone: Tone }> = {
  reservation_fee: { label: 'Visit fee paid', icon: 'lucide:calendar-check', tone: 'error' },
  reservation_income: { label: 'Visit income (agent)', icon: 'lucide:arrow-down-to-line', tone: 'success' },
  platform_commission: { label: 'Propella share (visit)', icon: 'lucide:coins', tone: 'primary' },
  reservation_refund: { label: 'Visit refund', icon: 'lucide:undo-2', tone: 'warning' },
  owner_refund: { label: 'Refund from agent', icon: 'lucide:undo-2', tone: 'warning' },
  platform_refund: { label: 'Refund from Propella', icon: 'lucide:undo-2', tone: 'warning' },
  stay_payment: { label: 'Stay paid by guest', icon: 'lucide:bed-double', tone: 'error' },
  stay_host_income: { label: 'Stay income (host)', icon: 'lucide:arrow-down-to-line', tone: 'success' },
  stay_platform_commission: { label: 'Propella share (stay)', icon: 'lucide:coins', tone: 'primary' },
  stay_processing_fee: { label: 'Mobile-money fee (stay)', icon: 'lucide:receipt', tone: 'neutral' },
  commission_payment: { label: 'Deal commission paid', icon: 'lucide:handshake', tone: 'primary' },
  withdrawal: { label: 'Withdrawal', icon: 'lucide:arrow-down-circle', tone: 'warning' },
};

const typeLabel = (type?: string) =>
  TYPES[type ?? '']?.label ?? String(type ?? 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const CategoryChip = ({ category }: { category?: string }) => {
  const c = CATEGORIES[category ?? 'other'] ?? CATEGORIES.other;
  return <Chip size="small" label={c.label} color={c.color} variant="outlined" />;
};

const TransactionFilter = (props: any) => (
  <Filter {...props}>
    <SelectInput
      source="category"
      label="Category"
      choices={Object.entries(CATEGORIES).map(([id, c]) => ({ id, name: c.label }))}
      alwaysOn
    />
    <ReferenceInput source="user_id" reference="profiles" alwaysOn>
      <AutocompleteInput
        label="User"
        optionText={(r: any) => (r ? r.full_name || r.email || '(no name)' : '')}
        filterToQuery={(q: string) => ({ 'full_name@ilike': q })}
        sx={{ minWidth: 220 }}
      />
    </ReferenceInput>
    <TextInput source="reference@ilike" label="Booking / reference" resettable />
    <TextInput source="provider_id@ilike" label="MeSomb ID" resettable />
    <SelectInput
      source="type"
      choices={Object.entries(TYPES).map(([id, t]) => ({ id, name: t.label }))}
    />
    <SelectInput
      source="status"
      choices={[
        { id: 'pending', name: 'Pending' },
        { id: 'completed', name: 'Completed' },
        { id: 'failed', name: 'Failed' },
      ]}
      alwaysOn
    />
  </Filter>
);

// The ledger books Propella's own share and fees to the platform account,
// which has no profile.
const PLATFORM_ID = '00000000-0000-0000-0000-000000000000';
const Who = () => {
  const r = useRecord<any>();
  if (r?.user_id === PLATFORM_ID) return <span>Propella</span>;
  return (
    <ReferenceField source="user_id" reference="profiles" link={false}>
      <TextField source="full_name" />
    </ReferenceField>
  );
};

const short = (v?: string | null) => (v ? `${String(v).slice(0, 8)}…` : '—');

const TransactionCard = () => {
  const r = useRecord<any>();
  if (!r) return null;
  const meta = TYPES[r.type] ?? { icon: 'lucide:circle-dollar-sign', tone: 'neutral' as const };
  const amountColor = Number(r.amount) < 0 ? Colors.error[700] : Colors.success[700];
  return (
    <Stack spacing={1.5}>
      <CardHeader
        avatar={<IconAvatar icon={meta.icon} tone={meta.tone} />}
        title={typeLabel(r.type)}
        subtitle={<Who />}
        right={<StatusChip source="status" />}
      />
      <Divider />
      <CardRow label="Category" value={<CategoryChip category={r.category} />} />
      <CardRow
        label="Amount"
        value={
          <Typography variant="body2" fontWeight={700} sx={{ color: amountColor }}>
            {formatXaf(r.amount)}
          </Typography>
        }
      />
      {r.reference && <CardRow label="Reference" value={short(r.reference)} />}
      {r.provider_id && <CardRow label="MeSomb ID" value={short(r.provider_id)} />}
      <CardRow label="When" value={new Date(r.created_at).toLocaleString('en-US')} />
    </Stack>
  );
};

const TransactionDatagrid = () => (
  <AdminTable bulkActionButtons={false}>
    <FunctionField label="Category" sortBy="category" render={(r: any) => <CategoryChip category={r.category} />} />
    <FunctionField label="Type" sortBy="type" render={(r: any) => typeLabel(r.type)} />
    <FunctionField label="User" render={() => <Who />} />
    <FunctionField
      label="Amount"
      sortBy="amount"
      render={(r: any) => (
        <Typography
          variant="body2"
          fontWeight={700}
          sx={{ color: Number(r.amount) < 0 ? Colors.error[700] : Colors.success[700] }}
        >
          {formatXaf(r.amount)}
        </Typography>
      )}
    />
    <FunctionField label="Status" render={() => <StatusChip source="status" />} />
    <FunctionField label="Reference" render={(r: any) => <Box component="span" title={r.reference || ''}>{short(r.reference)}</Box>} />
    <FunctionField label="MeSomb ID" render={(r: any) => <Box component="span" title={r.provider_id || ''}>{short(r.provider_id)}</Box>} />
    <DateField source="created_at" label="When" showTime />
  </AdminTable>
);

export const TransactionList = () => (
  <List
    resource="admin_payments"
    pagination={<AdminPagination />}
    className="admin-resource-list finance-list"
    sort={{ field: 'created_at', order: 'DESC' }}
    filters={<TransactionFilter />}
    sx={{ '& .RaList-content': { boxShadow: 'none' } }}
  >
    <FinanceHeading
      title="Transactions"
      description="Every payment in one place: visits, stays, commissions and withdrawals. Filter by category, or search a booking or MeSomb ID."
    />
    <ResponsiveList desktop={<TransactionDatagrid />} card={<TransactionCard />} rowClick={false} />
  </List>
);
