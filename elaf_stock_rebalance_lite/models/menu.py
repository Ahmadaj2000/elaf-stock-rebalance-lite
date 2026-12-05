from odoo import api, models

# Menus that only make sense in the Lite edition (usage counter, comparison page).
LITE_ONLY_MENUS = (
    'elaf_stock_rebalance_lite.menu_elaf_rebalance_usage',
    'elaf_stock_rebalance_lite.menu_elaf_rebalance_usage_log',
    'elaf_stock_rebalance_lite.menu_elaf_rebalance_comparison',
)


class IrUiMenu(models.Model):
    _inherit = 'ir.ui.menu'

    @api.model
    def _elaf_rb_menus_blacklist(self):
        """Ids of the Lite-only menus to hide: all of them while the Pro edition is installed."""
        res = []
        if self.env['elaf.rebalance.edition']._elaf_rebalance_is_pro():
            for xmlid in LITE_ONLY_MENUS:
                menu = self.env.ref(xmlid, raise_if_not_found=False)
                if menu:
                    res.append(menu.id)
        return res

    @api.model
    def _visible_menu_ids(self, debug=False):
        """Hide the Lite-only menus while the Pro edition is installed.

        Odoo 14 has no ``_load_menus_blacklist`` hook (15+): the visible menu set
        is filtered instead. Computed from the edition hook, so no record is
        modified: uninstalling Pro (registry reload) shows them again.
        """
        visible = super()._visible_menu_ids(debug=debug)
        hidden = self._elaf_rb_menus_blacklist()
        # never mutate the set cached by the core ormcache
        return visible - set(hidden) if hidden else visible
