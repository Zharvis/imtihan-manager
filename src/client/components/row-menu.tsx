import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  EllipsisIcon,
  TrashIcon,
} from "./ui/icons.tsx";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger,
} from "./ui/menu.tsx";

interface RowMenuProps {
  /** Tells one row's menu apart from the next, like "2. bölüm". */
  name: string;
  index: number;
  count: number;
  removeDisabled?: boolean;
  duplicateDisabled?: boolean;
  onMove: (to: number) => void;
  onDuplicate?: () => void;
  onRemove: () => void;
  className?: string;
}

/** What can be done with a whole row, folded away so that rows stay easy to scan. */
export function RowMenu({
  name,
  index,
  count,
  removeDisabled,
  duplicateDisabled,
  onMove,
  onDuplicate,
  onRemove,
  className,
}: RowMenuProps) {
  return (
    <Menu>
      <MenuTrigger
        variant="quiet"
        aria-label={`Seçenekler ${name}`}
        className={className}
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuContent align="end">
        {/* Moving keeps the menu open, because a row often moves several steps. */}
        <MenuItem
          closeOnSelect={false}
          disabled={index === 0}
          onSelect={() => onMove(index - 1)}
        >
          <MenuItemIcon>
            <ArrowUpIcon />
          </MenuItemIcon>
          Yukarı taşı
        </MenuItem>
        <MenuItem
          closeOnSelect={false}
          disabled={index === count - 1}
          onSelect={() => onMove(index + 1)}
        >
          <MenuItemIcon>
            <ArrowDownIcon />
          </MenuItemIcon>
          Aşağı taşı
        </MenuItem>
        {onDuplicate && (
          <MenuItem disabled={duplicateDisabled} onSelect={onDuplicate}>
            <MenuItemIcon>
              <CopyIcon />
            </MenuItemIcon>
            Çoğalt
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem disabled={removeDisabled} onSelect={onRemove}>
          <MenuItemIcon>
            <TrashIcon />
          </MenuItemIcon>
          Kaldır
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
