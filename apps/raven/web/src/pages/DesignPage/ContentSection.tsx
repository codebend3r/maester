import { useState } from 'react'
import { Button } from '@raven/ui'
import { MODAL_WIDTHS, Modal } from '@/components/Modal/Modal'
import { SECTION_IDS } from '@/pages/DesignPage/contents'
import { DESIGN_COPY } from '@/pages/DesignPage/copy'
import { DesignSection, Specimen } from '@/pages/DesignPage/DesignSection'
import styles from '@/pages/DesignPage/DesignPage.module.scss'

const COPY = DESIGN_COPY.content

type SampleDialogProps = { onClose: () => void }

// The dialog specimen: the frame every modal dialog in raven opens in.
const SampleDialog = ({ onClose }: SampleDialogProps) => (
  <Modal width={MODAL_WIDTHS.compact} title={COPY.dialogTitle} onClose={onClose}>
    <p className={styles.dialogText}>{COPY.dialogText}</p>
  </Modal>
)

export const ContentSection = () => {
  const [isOpen, setOpen] = useState(false)
  return (
    <DesignSection id={SECTION_IDS.content}>
      <Specimen name={COPY.table}>
        <table className={styles.table}>
          <caption>{COPY.caption}</caption>
          <thead>
            <tr>
              <th scope="col">{COPY.library}</th>
              <th scope="col" className={styles.number}>
                {COPY.videos}
              </th>
              <th scope="col" className={styles.number}>
                {COPY.size}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{COPY.movies}</th>
              <td className={styles.number}>{COPY.moviesVideos}</td>
              <td className={styles.number}>{COPY.moviesSize}</td>
            </tr>
            <tr>
              <th scope="row">{COPY.shows}</th>
              <td className={styles.number}>{COPY.showsVideos}</td>
              <td className={styles.number}>{COPY.showsSize}</td>
            </tr>
          </tbody>
        </table>
      </Specimen>

      <Specimen name={COPY.details}>
        <div className={styles.measure}>
          <details>
            <summary>{COPY.whyConvert}</summary>
            <p>{COPY.whyConvertAnswer}</p>
          </details>
          <details open>
            <summary>{COPY.finished}</summary>
            <p>{COPY.finishedAnswer}</p>
          </details>
        </div>
      </Specimen>

      <Specimen name={COPY.figure}>
        <figure className={styles.figure}>
          <div className={styles.figureFrame}>{COPY.figureFrame}</div>
          <figcaption>{COPY.figcaption}</figcaption>
        </figure>
      </Specimen>

      <Specimen name={COPY.dialog} note={COPY.dialogNote}>
        <div className={styles.row}>
          <Button onClick={() => setOpen(true)}>{COPY.openDialog}</Button>
        </div>
        {isOpen && <SampleDialog onClose={() => setOpen(false)} />}
      </Specimen>
    </DesignSection>
  )
}
