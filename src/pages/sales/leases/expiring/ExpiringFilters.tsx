import { Input, Radio, RadioGroup, Select } from "tdesign-react";
import type { ExpiryWindow, LeaseFilters, LeaseRow } from "../../../../types/lease";
import { uniqueValues } from "../../../../utils/filters";

export interface ExpiringFiltersProps {
  rows: LeaseRow[];
  filters: LeaseFilters;
  onChange: (next: LeaseFilters) => void;
}

const WINDOWS: ExpiryWindow[] = [7, 15, 30];

/** 筛选条：会所 / 到期窗口（默认 30）/ 楼层 / 产品类型 / 关键词（企业名）。 */
export function ExpiringFilters({ rows, filters, onChange }: ExpiringFiltersProps) {
  const siteOptions = [
    { label: "全部会所", value: "" },
    ...Array.from(new Map(rows.map((r) => [r.siteCode, r.siteName])).entries()).map(([code, name]) => ({
      label: `${code} ${name}`,
      value: code,
    })),
  ];
  const floorOptions = [{ label: "全部楼层", value: "" }, ...uniqueValues(rows, "floor").map((v) => ({ label: v, value: v }))];
  const productOptions = [
    { label: "全部产品类型", value: "" },
    ...uniqueValues(rows, "productType").map((v) => ({ label: v, value: v })),
  ];

  return (
    <div className="filters" data-testid="expiring-filters">
      <label className="filters__item">
        <span className="filters__label">会所</span>
        <Select
          data-testid="filter-site"
          value={filters.siteCode ?? ""}
          options={siteOptions}
          clearable
          onChange={(v) => onChange({ ...filters, siteCode: (v as string) || null })}
        />
      </label>
      <div className="filters__item">
        <span className="filters__label">到期窗口</span>
        <RadioGroup
          data-testid="filter-window"
          value={String(filters.expiryWindow)}
          onChange={(v) => onChange({ ...filters, expiryWindow: Number(v) as ExpiryWindow })}
        >
          {WINDOWS.map((w) => (
            <Radio key={w} value={String(w)}>
              {w} 天内
            </Radio>
          ))}
        </RadioGroup>
      </div>
      <label className="filters__item">
        <span className="filters__label">楼层</span>
        <Select
          data-testid="filter-floor"
          value={filters.floor ?? ""}
          options={floorOptions}
          clearable
          onChange={(v) => onChange({ ...filters, floor: (v as string) || null })}
        />
      </label>
      <label className="filters__item">
        <span className="filters__label">产品类型</span>
        <Select
          data-testid="filter-product"
          value={filters.productType ?? ""}
          options={productOptions}
          clearable
          onChange={(v) => onChange({ ...filters, productType: (v as string) || null })}
        />
      </label>
      <label className="filters__item filters__item--wide">
        <span className="filters__label">关键词（企业名）</span>
        <Input
          data-testid="filter-keyword"
          value={filters.keyword}
          clearable
          tips="输入企业名关键词"
          onChange={(v) => onChange({ ...filters, keyword: String(v) })}
        />
      </label>
    </div>
  );
}
