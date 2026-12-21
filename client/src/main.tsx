import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './auth'
import './styles/global.css'

dayjs.locale('zh-cn')

const FONT_SANS =
  "'Manrope', 'Noto Sans SC', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, sans-serif"

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1B1914',
          colorInfo: '#1B1914',
          colorLink: '#C2471F',
          colorLinkHover: '#9F3614',
          colorSuccess: '#2E6B4F',
          colorWarning: '#B9791A',
          colorError: '#B93A2A',
          colorTextBase: '#1B1914',
          colorBgBase: '#FBF9F3',
          colorBgLayout: '#F2EEE3',
          colorBgContainer: '#FBF9F3',
          colorBgElevated: '#FFFDF8',
          colorBorder: 'rgba(27, 25, 20, 0.16)',
          colorBorderSecondary: 'rgba(27, 25, 20, 0.08)',
          borderRadius: 10,
          borderRadiusLG: 18,
          borderRadiusSM: 8,
          fontFamily: FONT_SANS,
          fontSize: 14,
          controlHeight: 38,
          controlHeightLG: 46,
          boxShadowSecondary: '0 18px 48px rgba(27, 25, 20, 0.14)',
        },
        components: {
          Button: {
            borderRadius: 999,
            borderRadiusLG: 999,
            borderRadiusSM: 999,
            fontWeight: 600,
            primaryShadow: 'none',
            defaultShadow: 'none',
          },
          Card: {
            borderRadiusLG: 20,
            headerBg: 'transparent',
            paddingLG: 24,
          },
          Input: {
            borderRadius: 12,
            activeShadow: '0 0 0 3px rgba(194, 71, 31, 0.14)',
            hoverBorderColor: '#C2471F',
            activeBorderColor: '#C2471F',
          },
          Select: {
            borderRadius: 12,
            optionSelectedBg: 'rgba(194, 71, 31, 0.08)',
          },
          Table: {
            headerBg: 'transparent',
            headerColor: '#7A7364',
            headerSplitColor: 'transparent',
            borderColor: 'rgba(27, 25, 20, 0.07)',
            rowHoverBg: 'rgba(27, 25, 20, 0.03)',
          },
          Modal: {
            borderRadiusLG: 24,
            contentBg: '#FBF9F3',
            headerBg: 'transparent',
          },
          Drawer: {
            colorBgElevated: '#FBF9F3',
          },
          Tabs: {
            inkBarColor: '#C2471F',
            itemSelectedColor: '#1B1914',
            itemHoverColor: '#C2471F',
          },
          Progress: {
            defaultColor: '#C2471F',
            remainingColor: 'rgba(27, 25, 20, 0.08)',
          },
          Segmented: {
            itemSelectedBg: '#1B1914',
            itemSelectedColor: '#F7F3E9',
          },
          Tag: {
            borderRadiusSM: 999,
            defaultBg: 'rgba(27, 25, 20, 0.05)',
            defaultColor: '#5F594C',
          },
          Dropdown: {
            borderRadiusLG: 16,
            controlItemBgHover: 'rgba(27, 25, 20, 0.05)',
          },
          Form: {
            labelColor: '#6E6758',
            labelFontSize: 12,
          },
        },
      }}
    >
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </ConfigProvider>
  </React.StrictMode>
)
