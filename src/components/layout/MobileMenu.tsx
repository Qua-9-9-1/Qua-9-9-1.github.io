import { Menu } from 'lucide-react';
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarTrigger,
} from '../ui/menubar';
import SmartLink from '../ui/smartLink';
import { cn } from '../../lib/utils';

// Split from the Navbar: Radix menubar + floating-ui are only downloaded on
// mobile, where the burger menu is shown.
export default function MobileMenu({
  links,
  activePath,
}: {
  links: { to: string; label: string }[];
  activePath: string;
}) {
  return (
    <Menubar className="h-9 rounded-full border bg-background p-0 shadow-sm">
      <MenubarMenu>
        <MenubarTrigger
          className="h-9 w-9 justify-center rounded-full p-0"
          aria-label="Menu"
        >
          <Menu className="size-4" />
        </MenubarTrigger>
        <MenubarContent align="end" alignOffset={0}>
          {links.map((link) => (
            <SmartLink key={link.to} to={link.to}>
              <MenubarItem
                className={cn(
                  activePath === link.to && 'font-semibold text-primary'
                )}
              >
                {link.label}
              </MenubarItem>
            </SmartLink>
          ))}
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  );
}
