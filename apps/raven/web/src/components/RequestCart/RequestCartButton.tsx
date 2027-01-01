import { Icon } from '@raven/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { CountBadge } from '@/components/CountedIcon/CountedIcon'
import { REQUEST_CART_COPY } from '@/components/RequestCart/copy'
import styles from '@/components/RequestCart/RequestCartButton.module.scss'
import { APP_PATHS } from '@/lib/appPaths'
import { requestCartQuery } from '@/lib/queries'

/**
 * The request cart, held still in the window's top right corner over every
 * browsing page, with how many titles it holds on its corner. It opens
 * Requests checkout. Nothing until the cart is read, as from a server that keeps none.
 */
export const RequestCartButton = () => {
  const { data: cart } = useQuery(requestCartQuery)
  const count = cart?.titles.length ?? 0
  return (
    cart !== undefined && (
      <Link
        to={APP_PATHS.requestsCheckout}
        className={styles.button}
        aria-label={REQUEST_CART_COPY.cartWith({ count })}
        title={REQUEST_CART_COPY.cart}
      >
        <Icon name="cart" />
        <CountBadge count={count} className={styles.badge} />
      </Link>
    )
  )
}
